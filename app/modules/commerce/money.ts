export function formatEur(minor: number) {
  return new Intl.NumberFormat("bg-BG", { style: "currency", currency: "EUR" }).format(minor / 100);
}

export function minorToDecimal(minor: number) {
  return (minor / 100).toFixed(2);
}

export function parseDecimalToMinor(value: string) {
  const normalised = value.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null;
  const [whole, fraction = ""] = normalised.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

export function assertMinor(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid money amount.");
  return value;
}
