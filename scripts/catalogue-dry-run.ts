import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { csvHeaders } from "../app/modules/catalogue/import/contract.ts";
import type { CsvFile, ImportFiles } from "../app/modules/catalogue/import/contract.ts";
import { validateImport } from "../app/modules/catalogue/import/validate.ts";

const [directory, source, ...extra] = process.argv.slice(2);
if (!directory || !source || extra.length) {
  process.stderr.write("Usage: npm run catalogue:dry-run -- <input-directory> <source-system-slug>\n");
  process.exitCode = 2;
} else {
  try {
    const files: ImportFiles = {};
    for (const name of Object.keys(csvHeaders) as CsvFile[]) {
      try {
        const bytes = await readFile(join(directory, name));
        files[name] = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
          throw new Error(`Could not read ${name} as UTF-8.`, { cause: error });
        }
      }
    }
    const { report } = await validateImport(source, files);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    process.exitCode = report.counts.errors ? 1 : 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : "Could not read import files."}\n`);
    process.exitCode = 2;
  }
}
