import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { previewState } from "../app/modules/catalogue/public-data.ts";
import { applyPublicSnapshot, openPreviewDatabase, openRemoteDevDatabase } from "./public-catalogue-db.ts";
import { reconcile } from "./public-snapshot.ts";
import { assertLocalTarget, assertRemoteDevIdentity, parseTarget } from "./dev-target.ts";

function usage() {
  return "Usage: catalogue:public -- dry-run <archive-folder> | apply --target local|remote-dev <archive-folder> <dry-run.json> | apply-local <archive-folder> <dry-run.json>";
}

const argv = process.argv.slice(2);
try {
  const action = argv[0];
  if (action === "dry-run") {
    const input = argv[1];
    if (!input || argv.length !== 2) throw new Error(usage());
    const snapshot = await reconcile(input);
    process.stdout.write(`${JSON.stringify(snapshot.report, null, 2)}\n`);
    process.exitCode = Number(Boolean(snapshot.report.blocked || snapshot.report.errors.length));
  } else if (action === "apply-local" || action === "apply") {
    let target = "local";
    let input: string | undefined;
    let reviewedReport: string | undefined;
    if (action === "apply-local") {
      input = argv[1];
      reviewedReport = argv[2];
      if (!input || !reviewedReport || argv.length !== 3) throw new Error(usage());
    } else {
      const targetAt = argv.indexOf("--target");
      target = parseTarget(targetAt >= 0 ? argv[targetAt + 1] : undefined);
      const rest = argv.filter((value, index) => index !== 0 && index !== targetAt && index !== targetAt + 1);
      input = rest[0];
      reviewedReport = rest[1];
      if (!input || !reviewedReport || rest.length !== 2) throw new Error(usage());
    }
    if (input.includes("tests/fixtures") || input.includes("synthetic")) {
      throw new Error("Synthetic test fixtures cannot be imported into application databases.");
    }
    const snapshot = await reconcile(input);
    const reviewed = JSON.parse((await readFile(reviewedReport, "utf8")).replace(/^\uFEFF/, ""));
    if (reviewed.fingerprint !== snapshot.report.fingerprint ||
      reviewed.accepted !== snapshot.report.accepted || reviewed.blocked || reviewed.errors?.length ||
      snapshot.report.blocked || snapshot.report.errors.length) {
      throw new Error("A clean, fingerprint-matched dry-run report is required before applying.");
    }
    if (target === "local") {
      assertLocalTarget();
      execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
        "semence-dev", "--local", "--persist-to", previewState], {
        stdio: "inherit", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      });
      const platform = await openPreviewDatabase();
      try {
        const result = await applyPublicSnapshot(platform.env.DB, snapshot);
        process.stdout.write(`${result}: ${snapshot.report.accepted} local review records (${previewState})\n`);
      } finally {
        await platform.dispose();
      }
    } else {
      assertRemoteDevIdentity();
      execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
        "semence-dev", "--remote"], {
        stdio: "inherit", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
      });
      const platform = await openRemoteDevDatabase();
      try {
        const result = await applyPublicSnapshot(platform.env.DB, snapshot);
        process.stdout.write(`${result}: ${snapshot.report.accepted} remote DEV review records (semence-dev)\n`);
      } finally {
        await platform.dispose();
      }
    }
  } else {
    throw new Error(usage());
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
