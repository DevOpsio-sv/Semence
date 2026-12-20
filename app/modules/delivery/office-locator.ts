export const SPEEDY_OFFICE_LOCATOR_ORIGIN = "https://services.speedy.bg";
export const SPEEDY_OFFICE_LOCATOR_URL = "https://services.speedy.bg/office_locator_widget_v3/office_locator.php";

export type SpeedyOfficeKind = "OFFICE" | "APT";

export function speedyOfficeLocatorSrc(officeType: SpeedyOfficeKind) {
  const params = new URLSearchParams({
    lang: "bg",
    countryId: "100",
    officeType,
    pickUp: "1",
    dropOff: "1",
    showOfficesList: "1",
    selectOfficeButtonCaption: "Избери",
  });
  return `${SPEEDY_OFFICE_LOCATOR_URL}?${params.toString()}`;
}

export function parseOfficeLocatorMessage(data: unknown): number | null {
  if (typeof data === "number" && Number.isInteger(data) && data > 0) return data;
  if (typeof data === "string" && /^\d{1,10}$/.test(data.trim())) return Number(data.trim());
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (record.type === "siteSelected") return null;
    return parseOfficeLocatorMessage(record.id ?? record.officeId ?? record.officeID);
  }
  return null;
}
