import { readFileSync } from "node:fs";
import { csvHeaders } from "../../app/modules/catalogue/import/contract.ts";
import type { CsvFile, ImportFiles } from "../../app/modules/catalogue/import/contract.ts";

export function syntheticFiles(): ImportFiles {
  return Object.fromEntries((Object.keys(csvHeaders) as CsvFile[]).map((name) =>
    [name, readFileSync(new URL(`./catalogue-v1/${name}`, import.meta.url), "utf8")]));
}
