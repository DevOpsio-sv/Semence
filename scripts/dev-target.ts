import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

export const DEV_TARGET = {
  accountId: "e20fe5cf4d306d39ae8766ffa5461ed8",
  worker: "semence",
  databaseName: "semence-dev",
  databaseId: "921dfc88-6dd7-40bb-a075-45b3fe9204a6",
  binding: "DB",
  bucket: "semence-media-dev",
  host: "semence.vasileva-silvena.workers.dev",
} as const;

export type ImportTarget = "local" | "remote-dev";

export function parseTarget(value: string | undefined): ImportTarget {
  if (value === "local" || value === "remote-dev") return value;
  throw new Error("An explicit target is required: --target local | --target remote-dev");
}

function wrangler(args: string[]) {
  return execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), ...args], {
    encoding: "utf8",
    env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
  });
}

export function assertRemoteDevIdentity() {
  const whoami = wrangler(["whoami"]);
  if (!whoami.includes(DEV_TARGET.accountId)) {
    throw new Error("Cloudflare account does not match the authorized SEMENCE DEV account.");
  }
  const info = wrangler(["d1", "info", DEV_TARGET.databaseName, "--json"]);
  const parsed = JSON.parse(info) as { uuid?: string; name?: string; database_id?: string };
  const id = parsed.uuid ?? parsed.database_id;
  const name = parsed.name ?? DEV_TARGET.databaseName;
  if (id !== DEV_TARGET.databaseId || name !== DEV_TARGET.databaseName) {
    throw new Error(`Refusing to write: remote database identity mismatch (${name} ${id}).`);
  }
  if (DEV_TARGET.databaseName !== "semence-dev" || DEV_TARGET.bucket !== "semence-media-dev") {
    throw new Error("Production or unknown targets are not permitted.");
  }
  return parsed;
}

export function assertLocalTarget() {
  if (DEV_TARGET.databaseName !== "semence-dev") {
    throw new Error("Local imports must use the SEMENCE development database name.");
  }
}
