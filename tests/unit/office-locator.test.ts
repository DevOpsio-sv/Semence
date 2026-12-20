import { describe, expect, it } from "vitest";
import { parseOfficeLocatorMessage, speedyOfficeLocatorSrc } from "../../app/modules/delivery/office-locator";

describe("Speedy office locator widget contract", () => {
  it("builds the official V3 iframe URL for offices and lockers", () => {
    expect(speedyOfficeLocatorSrc("OFFICE")).toContain("https://services.speedy.bg/office_locator_widget_v3/office_locator.php");
    expect(speedyOfficeLocatorSrc("OFFICE")).toContain("officeType=OFFICE");
    expect(speedyOfficeLocatorSrc("APT")).toContain("officeType=APT");
    expect(speedyOfficeLocatorSrc("APT")).toContain("lang=bg");
  });

  it("accepts the documented postMessage office id payload", () => {
    expect(parseOfficeLocatorMessage(14)).toBe(14);
    expect(parseOfficeLocatorMessage("77")).toBe(77);
    expect(parseOfficeLocatorMessage({ id: 22 })).toBe(22);
    expect(parseOfficeLocatorMessage({ officeId: "9" })).toBe(9);
    expect(parseOfficeLocatorMessage({ type: "siteSelected", siteName: "SOFIA" })).toBeNull();
    expect(parseOfficeLocatorMessage("office")).toBeNull();
  });
});
