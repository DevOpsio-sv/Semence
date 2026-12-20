import { describe, expect, it } from "vitest";
import {
  adminAuthEnabled, cataloguePreviewEnabled, devUnknownStockPurchasable, isLoopbackHost, isRemoteDevRequest, testAdaptersEnabled,
} from "../../app/modules/runtime/environment.server";
import { catalogueMediaKey } from "../../app/modules/catalogue/media-route.server";
import { passwordHash, verifyPassword } from "../../app/modules/admin/auth.server";

const env = {
  SEMENCE_RUNTIME: "dev",
  SEMENCE_DEV_HOST: "semence.vasileva-silvena.workers.dev",
  CATALOGUE_PREVIEW_ENABLED: "true",
  ADMIN_AUTH_ENABLED: "true",
  ADMIN_LOCAL_AUTH_ENABLED: "true",
} as Env;

describe("runtime environment", () => {
  it("keeps local catalogue preview on loopback preview mode only", () => {
    const local = new URL("http://127.0.0.1:4173/shop");
    expect(cataloguePreviewEnabled(env, local, { viteDev: true, viteMode: "catalogue-preview" })).toBe(true);
    expect(cataloguePreviewEnabled(env, local, { viteDev: true, viteMode: "development" })).toBe(false);
  });

  it("enables remote DEV preview and admin without treating production hosts as DEV", () => {
    const remote = new URL("https://semence.vasileva-silvena.workers.dev/shop");
    const other = new URL("https://semence.bg/shop");
    expect(isRemoteDevRequest(env, remote)).toBe(true);
    expect(cataloguePreviewEnabled(env, remote)).toBe(true);
    expect(adminAuthEnabled(env, remote)).toBe(true);
    expect(isRemoteDevRequest(env, other)).toBe(false);
    expect(cataloguePreviewEnabled(env, other)).toBe(false);
    expect(isLoopbackHost("localhost")).toBe(true);
  });

  it("enables the unknown-stock purchase override only on DEV", () => {
    const remote = new URL("https://semence.vasileva-silvena.workers.dev/shop");
    const other = new URL("https://semence.bg/shop");
    const flagged = { ...env, DEV_UNTRACKED_UNKNOWN_STOCK: "true" } as Env;
    expect(devUnknownStockPurchasable(flagged, remote)).toBe(false);
    expect(devUnknownStockPurchasable(flagged, other)).toBe(false);
    expect(devUnknownStockPurchasable(flagged, new URL("http://127.0.0.1:4173/shop"))).toBe(true);
    expect(devUnknownStockPurchasable({ ...flagged, SEMENCE_RUNTIME: "production" } as Env, remote)).toBe(false);
    expect(devUnknownStockPurchasable(env, remote)).toBe(false);
  });

  it("keeps isolated test adapters on loopback and never in production", () => {
    const flagged = { ...env, COMMERCE_TEST_ADAPTERS: "true" } as Env;
    expect(testAdaptersEnabled(flagged, new URL("http://127.0.0.1:4173/checkout"))).toBe(true);
    expect(testAdaptersEnabled(flagged, new URL("https://semence.vasileva-silvena.workers.dev/checkout"))).toBe(false);
    expect(testAdaptersEnabled({ ...flagged, SEMENCE_RUNTIME: "production" } as Env, new URL("http://127.0.0.1:4173/checkout"))).toBe(false);
    expect(testAdaptersEnabled(env, new URL("http://127.0.0.1:4173/checkout"))).toBe(false);
  });

  it("accepts only deterministic catalogue media keys", () => {
    expect(catalogueMediaKey("/__p02b-media/il-tomato-roma-480.webp")).toBe("il-tomato-roma-480.webp");
    expect(catalogueMediaKey("/__p02b-media/1000-240.avif")).toBe("1000-240.avif");
    expect(catalogueMediaKey("/__p02b-media/../secret.webp")).toBeNull();
  });

  it("hashes passwords with PBKDF2 and verifies them", async () => {
    const stored = await passwordHash("correct horse battery");
    expect(stored.startsWith("pbkdf2$sha256$")).toBe(true);
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("wrong", stored)).toBe(false);
  });
});
