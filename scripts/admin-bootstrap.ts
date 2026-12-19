import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { assertRemoteDevIdentity, parseTarget } from "./dev-target.ts";
import { openPreviewDatabase, openRemoteDevDatabase } from "./public-catalogue-db.ts";

async function passwordHash(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations: 210_000 },
    key,
    256,
  );
  const hex = (buffer: ArrayBuffer | Uint8Array) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `pbkdf2$sha256$210000$${hex(salt)}$${hex(bits)}`;
}

function usage() {
  return "Usage: admin:bootstrap -- --target local|remote-dev --email <email> --name <display-name>\nPassword is read from ADMIN_BOOTSTRAP_PASSWORD.";
}

async function main() {
  const targetAt = process.argv.indexOf("--target");
  const emailAt = process.argv.indexOf("--email");
  const nameAt = process.argv.indexOf("--name");
  const target = parseTarget(targetAt >= 0 ? process.argv[targetAt + 1] : undefined);
  const email = (emailAt >= 0 ? process.argv[emailAt + 1] : "").toLowerCase().trim();
  const name = (nameAt >= 0 ? process.argv[nameAt + 1] : "").trim();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "";
  if (!email || !name || password.length < 12) throw new Error(usage());

  if (target === "remote-dev") {
    assertRemoteDevIdentity();
    execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
      "semence-dev", "--remote"], { stdio: "inherit", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" } });
  }

  const platform = target === "remote-dev" ? await openRemoteDevDatabase() : await openPreviewDatabase();
  try {
    const existing = await platform.env.DB.prepare("SELECT id FROM admin_users WHERE email = ?").bind(email).first();
    const hash = await passwordHash(password);
    if (existing) {
      await platform.env.DB.batch([platform.env.DB.prepare("UPDATE admin_users SET display_name = ?, password_hash = ?, active = 1 WHERE email = ?")
        .bind(name, hash, email)]);
      process.stdout.write(`updated administrator ${email} on ${target}\n`);
    } else {
      await platform.env.DB.batch([platform.env.DB.prepare("INSERT INTO admin_users (id,email,display_name,role,password_hash,active) VALUES (?,?,?,?,?,1)")
        .bind(crypto.randomUUID(), email, name, "owner", hash)]);
      process.stdout.write(`created administrator ${email} on ${target}\n`);
    }
  } finally {
    await platform.dispose();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
});
