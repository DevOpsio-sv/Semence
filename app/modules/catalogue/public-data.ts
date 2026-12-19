export const publicSource = "semence-bg-public";
export const previewMode = "catalogue-preview";
export const previewState = ".wrangler/semence-p02b";
export const mediaPath = "/__p02b-media";

export function searchKey(value: string) {
  return value.normalize("NFC").toLocaleLowerCase("bg-BG").replace(/\s+/g, " ").trim();
}

export type MediaRole =
  | "verified_cultivar"
  | "illustrative_crop"
  | "packaging_front"
  | "packaging_back"
  | "packaging_gallery";

export type MediaImage = {
  kind: "packaging" | "library";
  id: number | string;
  role: MediaRole;
  alt: string;
  label: string | null;
  avif: boolean;
  sizes: { width: number; height: number }[];
};
