import type { PackUnit } from "./values.ts";

export type Category = { slug: string; name: string; parent: string | null };
export type Product = {
  slug: string; name: string; description: string | null; crop: string | null;
  manufacturerKey: string | null; seoTitle: string | null; seoDescription: string | null;
};
export type Variant = {
  sku: string; label: string | null; unit: PackUnit | null; packMilli: number | null;
  priceMinor: number | null; currency: "EUR" | null; lowStockThreshold: number | null;
};
export type Media = { url: string; position: number; altText: string | null };
