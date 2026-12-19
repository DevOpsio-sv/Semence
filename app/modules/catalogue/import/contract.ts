import type { Category, Media, Product, Variant } from "../types.ts";

export const contractVersion = 1;
export const csvHeaders = {
  "categories-v1.csv": ["source_category", "slug", "name", "parent_slug"],
  "catalogue-v1.csv": [
    "external_product_id", "external_variant_id", "sku", "product_slug", "product_name", "description", "crop",
    "manufacturer_key", "manufacturer_name", "source_category", "variant_label", "pack_unit", "pack_quantity",
    "price", "currency", "physical_units", "low_stock_threshold", "source_url", "verification_status",
    "seo_title", "seo_description",
  ],
  "media-v1.csv": ["external_product_id", "position", "image_url", "alt_text"],
  "attributes-v1.csv": ["external_product_id", "attribute_key", "value"],
  "cultivation-v1.csv": ["sku", "plant_spacing_cm", "row_spacing_cm", "seeds_per_pack", "source_url", "verified_on"],
  "redirects-v1.csv": ["source_path", "target_path", "status"],
} as const;

export type CsvFile = keyof typeof csvHeaders;
export type ImportFiles = Partial<Record<CsvFile, string>>;
export type CsvField<F extends CsvFile> = (typeof csvHeaders)[F][number];
export type ImportIssue = {
  file: CsvFile | "source";
  line: number;
  field: string;
  code: string;
  severity: "error" | "warning";
  message: string;
};

export type NormalizedImport = {
  source: string;
  fingerprint: string;
  manufacturers: { key: string; name: string }[];
  categories: Category[];
  products: (Product & { externalId: string; categories: string[] })[];
  variants: (Variant & {
    externalId: string; externalProductId: string; physical: number | null; sourceUrl: string; line: number;
    verified: boolean;
  })[];
  media: (Media & { externalProductId: string })[];
  attributes: { externalProductId: string; key: string; value: string }[];
  cultivation: {
    sku: string; plantMm: number | null; rowMm: number | null; seeds: number | null; sourceUrl: string; verifiedOn: string;
  }[];
  redirects: { source: string; target: string | null; status: 200 | 301 | 410 }[];
};
