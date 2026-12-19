import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { previewState } from "../app/modules/catalogue/public-data.ts";
import { applyPublicSnapshot, openPreviewDatabase } from "./public-catalogue-db.ts";
import { reconcile } from "./public-snapshot.ts";

const [action, input, reviewedReport, ...extra] = process.argv.slice(2);
try {
  if (!input || extra.length || (action === "dry-run" ? reviewedReport : action !== "apply-local" || !reviewedReport)) {
    throw new Error("Usage: catalogue:public -- dry-run <archive-folder> | apply-local <archive-folder> <dry-run.json>");
  }
  const snapshot = await reconcile(input);
  if (action === "dry-run") {
    process.stdout.write(`${JSON.stringify(snapshot.report, null, 2)}\n`);
    process.exitCode = Number(Boolean(snapshot.report.blocked || snapshot.report.errors.length));
  } else {
    const reviewed = JSON.parse((await readFile(reviewedReport, "utf8")).replace(/^\uFEFF/, ""));
    if (reviewed.fingerprint !== snapshot.report.fingerprint ||
      reviewed.accepted !== snapshot.report.accepted || reviewed.blocked || reviewed.errors?.length ||
      snapshot.report.blocked || snapshot.report.errors.length) {
      throw new Error("A clean, fingerprint-matched dry-run report is required before applying.");
    }
    execFileSync(process.execPath, [resolve("node_modules/wrangler/bin/wrangler.js"), "d1", "migrations", "apply",
      "semence-db", "--local", "--persist-to", previewState], {
      stdio: "inherit", env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false" },
    });
    const platform = await openPreviewDatabase();
    try {
      const result = await applyPublicSnapshot(platform.env.DB, snapshot);
      process.stdout.write(`${result}: ${snapshot.report.accepted} local review records (${previewState})\n`);
    } finally {
      await platform.dispose();
    }
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
