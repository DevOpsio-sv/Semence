export type SpeedyConfig = { userName: string; password: string };

export function speedyConfigured(env: Env) {
  return Boolean(env.SPEEDY_USERNAME && env.SPEEDY_PASSWORD);
}

export function speedyConfig(env: Env): SpeedyConfig | null {
  if (!speedyConfigured(env)) return null;
  return { userName: env.SPEEDY_USERNAME!, password: env.SPEEDY_PASSWORD! };
}

const BASE = "https://api.speedy.bg/v1";

async function speedyPost<T>(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
  const json = await response.json() as T & { error?: { message?: string } };
  if (!response.ok || json.error) throw new Error(json.error?.message || `Speedy request failed (${response.status})`);
  return json;
}

export async function findSites(config: SpeedyConfig, name: string) {
  return speedyPost<{ sites?: { id: number; name: string; postCode?: string }[] }>("/location/site", {
    ...config, language: "BG", countryId: 100, name,
  });
}

export async function findOffices(config: SpeedyConfig, query: { siteId?: number; name?: string; apt?: boolean }) {
  return speedyPost<{ offices?: { id: number; name: string; type?: string; address?: { fullAddressString?: string } }[] }>("/location/office", {
    ...config, language: "BG", countryId: 100, siteId: query.siteId, name: query.name,
    officeType: query.apt ? ["APT"] : ["OFFICE"], limit: 20,
  });
}

export async function validateAddress(config: SpeedyConfig, address: Record<string, unknown>) {
  return speedyPost<{ valid?: boolean }>("/validation/address", { ...config, language: "BG", address });
}

export async function calculateShipment(config: SpeedyConfig, input: {
  officeId?: number;
  siteId?: number;
  address?: string;
  postcode?: string;
  weightKg: number;
  serviceIds: number[];
  codMinor?: number;
}) {
  const recipient = input.officeId
    ? { privatePerson: true, pickupOfficeId: input.officeId }
    : { privatePerson: true, addressLocation: { siteId: input.siteId, postCode: input.postcode, addressNote: input.address } };
  return speedyPost<{ calculations?: { serviceId: number; price?: { total?: number; currency?: string } }[] }>("/calculate", {
    ...config,
    language: "BG",
    recipient,
    service: { serviceIds: input.serviceIds, autoAdjustPickupDate: true },
    content: { parcelsCount: 1, totalWeight: input.weightKg, contents: "SEEDS", package: "BOX" },
    payment: {
      courierServicePayer: "SENDER",
      ...(input.codMinor ? { cashOnDelivery: { amount: input.codMinor / 100, processingType: "CASH" } } : {}),
    },
  });
}

export async function createShipment(config: SpeedyConfig, input: Record<string, unknown>) {
  return speedyPost<{ id?: string; parcels?: { id: string }[] }>("/shipment", { ...config, language: "BG", ...input });
}

export async function printShipment(config: SpeedyConfig, parcelId: string) {
  const response = await fetch(`${BASE}/print`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ ...config, paperSize: "A6", format: "pdf", parcels: [{ parcel: { id: parcelId } }] }),
  });
  if (!response.ok) throw new Error("Speedy label request failed.");
  return response;
}

export async function trackShipment(config: SpeedyConfig, parcelId: string) {
  return speedyPost<{ parcels?: { parcelId: string; operations?: { description?: string }[] }[] }>("/track", {
    ...config, language: "BG", parcels: [{ id: parcelId }],
  });
}

export async function cancelShipment(config: SpeedyConfig, shipmentId: string, comment: string) {
  return speedyPost("/shipment/cancel", { ...config, shipmentId, comment });
}

export const SPEEDY_SERVICE_STANDARD = 505;
