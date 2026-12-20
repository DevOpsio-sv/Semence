import { afterEach, describe, expect, it, vi } from "vitest";
import { calculateShipment, getOffice, SpeedyError } from "../../app/modules/delivery/speedy.server";

const config = { userName: "user", password: "secret" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Speedy REST client", () => {
  it("sends credentials in the JSON body and rejects application errors", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.userName).toBe("user");
      expect(body.password).toBe("secret");
      expect(String(_url)).not.toContain("secret");
      return new Response(JSON.stringify({ error: { message: "Invalid credentials", context: "auth" } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(getOffice(config, 14)).rejects.toBeInstanceOf(SpeedyError);
  });

  it("reads calculation totals from the official calculate contract", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      calculations: [{ serviceId: 505, price: { total: 6.5, currency: "EUR" } }],
    }), { status: 200 })));
    const result = await calculateShipment(config, {
      recipient: { privatePerson: true, pickupOfficeId: 14 },
      serviceIds: [505],
      weightKg: 0.4,
    });
    expect(result.calculations?.[0]?.price?.total).toBe(6.5);
  });

  it("fails closed on HTTP errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 503 })));
    await expect(getOffice(config, 14)).rejects.toThrow(/невалиден отговор|неуспешна/);
  });
});
