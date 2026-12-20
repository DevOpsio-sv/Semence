export type InventoryMode = "tracked" | "untracked" | "unavailable";

export type SellableVariant = {
  sku: string;
  sku_origin: "merchant" | "source";
  product_id: string;
  product_name: string;
  product_slug: string;
  publication_status: string;
  label: string | null;
  pack_unit: string | null;
  pack_quantity_milli: number | null;
  price_minor: number | null;
  shipping_weight_g: number | null;
  inventory_mode: InventoryMode;
  available_units: number | null;
  stock_known: number;
};

export type PurchaseOptions = {
  allowDraft: boolean;
  devUnknownStockPurchasable: boolean;
};

export type PurchaseDecision = {
  purchasable: boolean;
  tracksStock: boolean;
  maxQuantity: number;
  reason: string | null;
  label: string;
};

export function contentWeightGrams(variant: Pick<SellableVariant, "pack_unit" | "pack_quantity_milli" | "shipping_weight_g">) {
  if (variant.shipping_weight_g && variant.shipping_weight_g > 0) return variant.shipping_weight_g;
  if (variant.pack_unit === "g" && variant.pack_quantity_milli) return Math.ceil(variant.pack_quantity_milli / 1000);
  if (variant.pack_unit === "kg" && variant.pack_quantity_milli) return variant.pack_quantity_milli;
  return null;
}

export function evaluatePurchase(variant: SellableVariant | null, options: Pick<PurchaseOptions, "devUnknownStockPurchasable">): PurchaseDecision {
  if (!variant) {
    return { purchasable: false, tracksStock: false, maxQuantity: 0, reason: "Продуктът не е намерен.", label: "Не е намерен" };
  }
  if (variant.price_minor === null) {
    return { purchasable: false, tracksStock: false, maxQuantity: 0, reason: "Цената не е потвърдена.", label: "Цената не е потвърдена" };
  }
  if (variant.inventory_mode === "unavailable") {
    return { purchasable: false, tracksStock: false, maxQuantity: 0, reason: "Продуктът не е наличен за поръчка.", label: "Не е наличен" };
  }
  if (variant.inventory_mode === "untracked") {
    return { purchasable: true, tracksStock: false, maxQuantity: 99, reason: null, label: "Поръчва се без складово проследяване" };
  }
  if (!variant.stock_known) {
    if (options.devUnknownStockPurchasable) {
      return {
        purchasable: true, tracksStock: false, maxQuantity: 99, reason: null,
        label: "DEV тест: наличността не е записана в склада",
      };
    }
    return {
      purchasable: false, tracksStock: true, maxQuantity: 0,
      reason: "Наличността не е потвърдена. Продуктът не може да бъде поръчан.",
      label: "Не е потвърдена",
    };
  }
  const available = variant.available_units ?? 0;
  if (available < 1) {
    return { purchasable: false, tracksStock: true, maxQuantity: 0, reason: "Продуктът е изчерпан.", label: "Изчерпан" };
  }
  return { purchasable: true, tracksStock: true, maxQuantity: available, reason: null, label: `${available} бр.` };
}

export function purchaseBlockReason(variant: SellableVariant | null, options: Pick<PurchaseOptions, "devUnknownStockPurchasable"> = { devUnknownStockPurchasable: false }) {
  return evaluatePurchase(variant, options).reason;
}

export function quantityBlockReason(variant: SellableVariant, quantity: number, options: Pick<PurchaseOptions, "devUnknownStockPurchasable">) {
  const decision = evaluatePurchase(variant, options);
  if (!decision.purchasable) return decision.reason;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return "Невалидно количество.";
  if (decision.tracksStock && quantity > decision.maxQuantity) return "Няма достатъчна потвърдена наличност.";
  if (quantity > decision.maxQuantity) return "Количеството надвишава допустимия максимум.";
  return null;
}
