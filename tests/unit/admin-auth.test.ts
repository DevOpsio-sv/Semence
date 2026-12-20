import { describe, expect, it } from "vitest";
import { safeAdminNext } from "../../app/modules/admin/auth.server";
import { passwordHash, verifyPassword } from "../../app/modules/admin/password";
import {
  assertEmailAvailable,
  createAdministrator,
  parseBootstrapArgs,
  validateEmail,
  validatePassword,
} from "../../scripts/admin-bootstrap-lib.ts";
import { parseTarget } from "../../scripts/dev-target.ts";

describe("admin authentication helpers", () => {
  it("keeps post-login redirects on administrator paths", () => {
    expect(safeAdminNext("/admin/products")).toBe("/admin/products");
    expect(safeAdminNext("/admin/orders?status=open")).toBe("/admin/orders?status=open");
    expect(safeAdminNext("https://example.invalid/admin")).toBe("/admin");
    expect(safeAdminNext("//evil.example/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/login")).toBe("/admin");
    expect(safeAdminNext("/shop")).toBe("/admin");
  });

  it("hashes bootstrap passwords with the application PBKDF2 mechanism", async () => {
    const stored = await passwordHash("correct horse battery");
    expect(stored.startsWith("pbkdf2$sha256$100000$")).toBe(true);
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
  });

  it("parses bootstrap arguments without accepting passwords or replacement flags", () => {
    expect(parseBootstrapArgs(["--target", "remote-dev", "--email", "Admin@Semence.DEV"], parseTarget)).toEqual({
      target: "remote-dev",
      email: "admin@semence.dev",
      name: "SEMENCE Administrator",
      persistTo: undefined,
    });
    expect(() => parseBootstrapArgs(["--target", "remote-dev", "--password", "secret"], parseTarget))
      .toThrow(/replacement flags/);
    expect(() => validateEmail("not-an-email")).toThrow(/valid administrator email/);
    expect(() => validatePassword("short")).toThrow(/at least 12/);
  });

  it("refuses to replace an existing administrator", async () => {
    let reads = 0;
    const db = {
      prepare() {
        return {
          bind() {
            return {
              async first() {
                reads += 1;
                return reads === 1 ? { name: "admin_users" } : { id: "existing", email: "admin@semence.dev" };
              },
              async run() { throw new Error("write should not run"); },
            };
          },
        };
      },
    };
    await expect(assertEmailAvailable({
      prepare() {
        return {
          bind() {
            return {
              async first() { return { id: "existing", email: "admin@semence.dev" }; },
              async run() { throw new Error("write should not run"); },
            };
          },
        };
      },
    }, "admin@semence.dev")).rejects.toThrow(/Refusing to replace/);
    await expect(createAdministrator(db, {
      email: "admin@semence.dev",
      name: "SEMENCE Administrator",
      password: "correct horse battery",
    })).rejects.toThrow(/Refusing to replace/);
  });
});
