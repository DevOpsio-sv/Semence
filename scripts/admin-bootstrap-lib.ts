import { stdin, stdout } from "node:process";
import { passwordHash } from "../app/modules/admin/password.ts";

export const MIN_ADMIN_PASSWORD_LENGTH = 12;

export type BootstrapTarget = "local" | "remote-dev";

export type BootstrapArgs = {
  target: BootstrapTarget;
  email: string;
  name: string;
  persistTo?: string;
};

export type AdminWriter = {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first(): Promise<unknown>;
      run(): Promise<unknown>;
    };
  };
};

export function usage() {
  return [
    "Usage: npm run admin:bootstrap -- --target local|remote-dev --email <email> [--name <display-name>]",
    "The administrator password is prompted interactively and is never read from argv or committed files.",
  ].join("\n");
}

export function flagValue(argv: string[], flag: string) {
  const index = argv.indexOf(flag);
  return index >= 0 ? argv[index + 1] : undefined;
}

export function normalizeEmail(value: string) {
  return value.toLowerCase().trim();
}

export function validateEmail(email: string) {
  if (email.length < 3 || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid administrator email is required.");
  }
  return email;
}

export function validateDisplayName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Administrator display name is required.");
  if (trimmed.length > 120) throw new Error("Administrator display name is too long.");
  return trimmed;
}

export function validatePassword(password: string) {
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`Administrator password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.`);
  }
  if (password.length > 256) throw new Error("Administrator password is too long.");
  return password;
}

export function parseBootstrapArgs(argv: string[], targetParser: (value: string | undefined) => BootstrapTarget): BootstrapArgs {
  const target = targetParser(flagValue(argv, "--target"));
  const email = normalizeEmail(flagValue(argv, "--email") ?? "");
  const name = (flagValue(argv, "--name") ?? "SEMENCE Administrator").trim();
  const persistTo = flagValue(argv, "--persist");
  if (argv.includes("--password") || argv.includes("--replace") || argv.includes("--force")) {
    throw new Error("Passwords and administrator replacement flags are not accepted.");
  }
  return { target, email, name, persistTo };
}

export async function promptVisible(label: string) {
  if (!stdin.isTTY || !stdout.isTTY) throw new Error("Interactive input is required.");
  stdout.write(label);
  stdin.resume();
  stdin.setEncoding("utf8");
  return await new Promise<string>((resolve, reject) => {
    const onData = (chunk: string) => {
      cleanup();
      resolve(chunk.replace(/\r?\n$/, ""));
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      stdin.off("data", onData);
      stdin.off("error", onError);
      stdin.pause();
    };
    stdin.on("data", onData);
    stdin.on("error", onError);
  });
}

export async function promptHidden(label: string) {
  if (!stdin.isTTY || !stdout.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("A TTY is required to enter the administrator password.");
  }
  stdout.write(label);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  let value = "";
  return await new Promise<string>((resolve, reject) => {
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.off("data", onData);
      stdin.pause();
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\n" || char === "\r" || char === "\u0004") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          cleanup();
          stdout.write("\n");
          reject(new Error("Cancelled."));
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += char;
      }
    };
    stdin.on("data", onData);
  });
}

export async function readBootstrapPassword() {
  const password = validatePassword(await promptHidden("Administrator password: "));
  const confirm = await promptHidden("Confirm administrator password: ");
  if (password !== confirm) throw new Error("Administrator passwords do not match.");
  return password;
}

export async function assertAdminSchema(db: AdminWriter) {
  const table = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'admin_users'").bind().first() as { name?: string } | null;
  if (!table?.name) {
    throw new Error("admin_users is missing. Apply the SEMENCE D1 migrations before creating an administrator.");
  }
}

export async function assertEmailAvailable(db: AdminWriter, email: string) {
  const existing = await db.prepare("SELECT id, email FROM admin_users WHERE email = ?").bind(email).first() as { id?: string; email?: string } | null;
  if (existing) {
    throw new Error(`Administrator ${email} already exists. Refusing to replace existing administrators.`);
  }
}

export async function createAdministrator(db: AdminWriter, input: { email: string; name: string; password: string }) {
  await assertAdminSchema(db);
  await assertEmailAvailable(db, input.email);
  const hash = await passwordHash(input.password);
  try {
    await db.prepare("INSERT INTO admin_users (id,email,display_name,role,password_hash,active) VALUES (?,?,?,?,?,1)")
      .bind(crypto.randomUUID(), input.email, input.name, "owner", hash).run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/unique|constraint/i.test(message)) {
      throw new Error(`Administrator ${input.email} already exists. Refusing to replace existing administrators.`);
    }
    throw error;
  }
}
