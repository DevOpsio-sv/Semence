import { describe, expect, it } from "vitest";
import { NOINDEX_ROBOTS_VALUE, withSecurityHeaders } from "../../app/lib/security";

describe("security headers", () => {
  it("sets noindex and no-store headers", () => {
    const headers = withSecurityHeaders({ "Content-Type": "text/plain" });
    expect(headers.get("X-Robots-Tag")).toBe(NOINDEX_ROBOTS_VALUE);
    expect(headers.get("Cache-Control")).toContain("no-store");
    expect(headers.get("Content-Type")).toBe("text/plain");
    expect(headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("overrides caller values with enforced security values where set", () => {
    const headers = withSecurityHeaders({ "X-Robots-Tag": "all" });
    expect(headers.get("X-Robots-Tag")).toBe(NOINDEX_ROBOTS_VALUE);
  });
});
