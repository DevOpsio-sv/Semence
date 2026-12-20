const BASE = "https://api.speedy.bg/v1";
const TIMEOUT_MS = 12_000;
const SAFE_RETRY_PATHS = new Set([
  "/location/site",
  "/location/street",
  "/location/office",
  "/services/destination",
  "/calculate",
  "/validation/address",
  "/track",
  "/shipment/search",
  "/shipment/info",
]);

export type SpeedyConfig = { userName: string; password: string };

export type SpeedyOffice = {
  id: number;
  name: string;
  siteId?: number;
  type?: "OFFICE" | "APT";
  address?: { fullAddressString?: string; siteName?: string };
};

export type SpeedySite = { id: number; name: string; postCode?: string; type?: string };
export type SpeedyStreet = { id: number; name: string; type?: string; siteId?: number };

export class SpeedyError extends Error {
  constructor(message: string, readonly status?: number, readonly context?: string) {
    super(message);
    this.name = "SpeedyError";
  }
}

export function speedyConfigured(env: Env) {
  return Boolean(env.SPEEDY_USERNAME && env.SPEEDY_PASSWORD);
}

export function speedyConfig(env: Env): SpeedyConfig | null {
  if (!speedyConfigured(env)) return null;
  return { userName: env.SPEEDY_USERNAME!, password: env.SPEEDY_PASSWORD! };
}

function authBody(config: SpeedyConfig, extra: Record<string, unknown> = {}) {
  return { userName: config.userName, password: config.password, language: "BG", ...extra };
}

function applicationError(json: unknown) {
  if (!json || typeof json !== "object") return null;
  const error = (json as { error?: { message?: string; context?: string } }).error;
  if (!error) return null;
  return { message: error.message || "Speedy върна грешка.", context: error.context };
}

async function speedyFetch(path: string, body: Record<string, unknown>, retrySafe: boolean) {
  const attempt = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await fetch(`${BASE}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    return await attempt();
  } catch (error) {
    if (!retrySafe) throw new SpeedyError("Speedy не отговори навреме.");
    try {
      return await attempt();
    } catch {
      throw new SpeedyError(error instanceof Error && error.name === "AbortError"
        ? "Speedy не отговори навреме."
        : "Връзката със Speedy е недостъпна.");
    }
  }
}

async function speedyJson<T>(config: SpeedyConfig, path: string, extra: Record<string, unknown> = {}, options: { retry?: boolean } = {}) {
  const retry = options.retry ?? ((SAFE_RETRY_PATHS.has(path.split("/").slice(0, 3).join("/")) || path.startsWith("/location/office/")));

  const response = await speedyFetch(path, authBody(config, extra), retry);
  let json: T & { error?: { message?: string; context?: string } };
  try {
    json = await response.json() as T & { error?: { message?: string; context?: string } };
  } catch {
    throw new SpeedyError(`Speedy върна невалиден отговор (${response.status}).`, response.status);
  }
  const appError = applicationError(json);
  if (!response.ok || appError) {
    throw new SpeedyError(appError?.message || `Speedy заявката е неуспешна (${response.status}).`, response.status, appError?.context);
  }
  return json;
}

export async function findSites(config: SpeedyConfig, name: string) {
  return speedyJson<{ sites?: SpeedySite[] }>(config, "/location/site", { countryId: 100, name });
}

export async function findStreets(config: SpeedyConfig, siteId: number, name: string) {
  return speedyJson<{ streets?: SpeedyStreet[] }>(config, "/location/street", { siteId, name });
}

export async function getOffice(config: SpeedyConfig, officeId: number) {
  const result = await speedyJson<{ office?: SpeedyOffice | null }>(config, `/location/office/${officeId}`);
  if (!result.office?.id) throw new SpeedyError("Избраният офис или автомат не е намерен в Speedy.");
  return result.office;
}

export async function destinationServices(config: SpeedyConfig, recipient: Record<string, unknown>) {
  const date = new Date().toISOString().slice(0, 10);
  return speedyJson<{ services?: { id: number; name?: string }[] }>(config, "/services/destination", {
    date,
    recipient,
  });
}

export async function validateAddress(config: SpeedyConfig, address: Record<string, unknown>) {
  const result = await speedyJson<{ valid?: boolean }>(config, "/validation/address", { address });
  if (result.valid === false) throw new SpeedyError("Адресът не е валиден според Speedy.");
  return result;
}

export async function calculateShipment(config: SpeedyConfig, input: {
  recipient: Record<string, unknown>;
  serviceIds: number[];
  weightKg: number;
  parcelsCount?: number;
  codAmount?: number;
}) {
  return speedyJson<{
    calculations?: {
      serviceId: number;
      price?: { total?: number; currency?: string };
      pickupDate?: string;
      deliveryDeadline?: string;
      error?: { message?: string };
    }[];
  }>(config, "/calculate", {
    recipient: input.recipient,
    service: {
      autoAdjustPickupDate: true,
      serviceIds: input.serviceIds,
      ...(input.codAmount ? { additionalServices: { cod: { amount: input.codAmount, processingType: "CASH" } } } : {}),
    },
    content: { parcelsCount: input.parcelsCount ?? 1, totalWeight: input.weightKg },
    payment: { courierServicePayer: "SENDER" },
  });
}

export async function createShipment(config: SpeedyConfig, input: Record<string, unknown>) {
  return speedyJson<{
    id?: string;
    parcels?: { id: string }[];
    price?: { total?: number; currency?: string };
    pickupDate?: string;
    deliveryDeadline?: string;
  }>(config, "/shipment", input, { retry: false });
}

export async function printShipment(config: SpeedyConfig, parcelIds: string[]) {
  const response = await speedyFetch("/print", authBody(config, {
    paperSize: "A4",
    format: "pdf",
    parcels: parcelIds.map((id) => ({ parcel: { id } })),
  }), true);
  const contentType = response.headers.get("content-type") || "";
  const bytes = new Uint8Array(await response.arrayBuffer());
  const isPdf = bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (!response.ok || !isPdf) {
    let message = "Товарителницата не можа да бъде изтеглена.";
    if (contentType.includes("json") || !isPdf) {
      try {
        const json = JSON.parse(new TextDecoder().decode(bytes)) as { error?: { message?: string } };
        if (json.error?.message) message = json.error.message;
      } catch {
        // Keep the generic message when Speedy did not return JSON.
      }
    }
    throw new SpeedyError(message, response.status);
  }
  return bytes;
}

export async function trackShipment(config: SpeedyConfig, parcelIds: string[], lastOperationOnly = false) {
  return speedyJson<{
    parcels?: {
      parcelId: string;
      operations?: { dateTime?: string; operationCode?: number; description?: string; place?: string }[];
      error?: { message?: string };
    }[];
  }>(config, "/track", {
    parcels: parcelIds.slice(0, 10).map((id) => ({ id })),
    lastOperationOnly,
  });
}

export async function cancelShipment(config: SpeedyConfig, shipmentId: string, comment: string) {
  return speedyJson<Record<string, unknown>>(config, "/shipment/cancel", {
    shipmentId,
    comment: comment.slice(0, 1024),
  }, { retry: false });
}

export async function findParcelsByRef(config: SpeedyConfig, ref: string) {
  return speedyJson<{ barcodes?: string[]; parcels?: { id?: string; shipmentId?: string }[] }>(config, "/shipment/search", {
    ref,
    searchInRef: 1,
    shipmentsOnly: true,
  });
}

export async function shipmentInfo(config: SpeedyConfig, shipmentIds: string[]) {
  return speedyJson<{ shipments?: { id?: string; parcels?: { id: string }[] }[] }>(config, "/shipment/info", { shipmentIds });
}

export function pickCalculation(calculations: {
  serviceId: number;
  price?: { total?: number; currency?: string };
  pickupDate?: string;
  deliveryDeadline?: string;
  error?: { message?: string };
}[] | undefined) {
  const priced = (calculations ?? []).filter((row) => typeof row.price?.total === "number" && !row.error);
  if (!priced.length) {
    const firstError = calculations?.find((row) => row.error?.message)?.error?.message;
    throw new SpeedyError(firstError || "Speedy не върна цена за доставка.");
  }
  priced.sort((a, b) => (a.price!.total ?? 0) - (b.price!.total ?? 0));
  return priced[0];
}
