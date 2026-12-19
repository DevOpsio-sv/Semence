export const skuPattern = /^[A-Z0-9][A-Z0-9._-]{0,63}$/;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const packUnits = ["seed", "piece", "g", "kg"] as const;
export type PackUnit = (typeof packUnits)[number];

export function normalizeSku(value: string) {
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value)) return value.toUpperCase();
}

export function decimalUnits(text: string, scale: number): number | undefined {
  const [whole, fraction = ""] = text.split(".");
  if (!/^\d+(?:\.\d+)?$/.test(text) || fraction.length > scale || whole.length > 16) return;
  const value = Number(`${whole}${fraction.padEnd(scale, "0")}`);
  if (Number.isSafeInteger(value)) return value;
}

export function nonnegativeInteger(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function httpReference(value: string) {
  if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\\p{Cc}]/u.test(value)) return;
  const url = URL.parse(value);
  if (url && !url.username && !url.password) return url.href;
}

export function productPath(slug: string) {
  return `/shop/${slug}`;
}

export function legacyPath(value: string) {
  if (!value.startsWith("/") || /[?#\\\s]/u.test(value)) return;
  if (value === "/") return value;
  const parts = value.slice(1).replace(/\/$/, "").split("/");
  try {
    const decoded = parts.map((part) => decodeURIComponent(part).normalize("NFC"));
    if (decoded.some((part) => !part || part === "." || part === ".." ||
      /[/?#\\%\p{Cc}]/u.test(part))) return;
    return `/${decoded.map(encodeURIComponent).join("/")}`;
  } catch {
    return undefined;
  }
}
