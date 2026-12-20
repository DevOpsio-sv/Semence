import { DEV_TARGET, assertLocalTarget, assertRemoteDevIdentity, parseTarget } from "./dev-target.ts";
import { openLocalDevDatabase, openRemoteDevDatabase } from "./public-catalogue-db.ts";
import {
  createAdministrator,
  normalizeEmail,
  parseBootstrapArgs,
  promptVisible,
  readBootstrapPassword,
  usage,
  validateDisplayName,
  validateEmail,
} from "./admin-bootstrap-lib.ts";

async function main() {
  const args = parseBootstrapArgs(process.argv, parseTarget);
  let email = args.email;
  if (!email) email = normalizeEmail(await promptVisible("Administrator email: "));
  email = validateEmail(email);
  const name = validateDisplayName(args.name || await promptVisible("Administrator display name: "));
  const password = await readBootstrapPassword();

  if (args.target === "remote-dev") assertRemoteDevIdentity();
  else assertLocalTarget();

  const platform = args.target === "remote-dev"
    ? await openRemoteDevDatabase()
    : await openLocalDevDatabase(args.persistTo);
  try {
    await createAdministrator(platform.env.DB, { email, name, password });
    const loginUrl = args.target === "remote-dev"
      ? `https://${DEV_TARGET.host}/admin/login`
      : "http://127.0.0.1:4173/admin/login";
    process.stdout.write(`created administrator ${email} on ${args.target}\n`);
    process.stdout.write(`login: ${loginUrl}\n`);
  } finally {
    await platform.dispose();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.stderr.write(`${usage()}\n`);
  process.exitCode = 2;
});
