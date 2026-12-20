import { cataloguePreviewEnabled, devUnknownStockPurchasable } from "../runtime/environment.server";
import type { PurchaseOptions } from "./availability";

export function purchaseOptions(env: Env, request: Request): PurchaseOptions {
  const url = new URL(request.url);
  return {
    allowDraft: cataloguePreviewEnabled(env, url, { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE }),
    devUnknownStockPurchasable: devUnknownStockPurchasable(env, url),
  };
}
