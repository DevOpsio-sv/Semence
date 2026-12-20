import { describe, expect, it } from "vitest";
import { formatEur, minorToDecimal, parseDecimalToMinor } from "../../app/modules/commerce/money";
import { contentWeightGrams, evaluatePurchase, purchaseBlockReason, type SellableVariant } from "../../app/modules/commerce/availability";

const unknown: SellableVariant = {
  sku: "WC1", sku_origin: "source", product_id: "wc:1", product_name: "Test", product_slug: "wc-1",
  publication_status: "draft", label: null, pack_unit: "g", pack_quantity_milli: 2000, price_minor: 120,
  shipping_weight_g: null, inventory_mode: "tracked", available_units: null, stock_known: 0,
};
import { concatenateMyposValues } from "../../app/modules/payments/mypos.server";

describe("commerce money and availability", () => {
  it("stores and formats integer minor units", () => {
    expect(minorToDecimal(120)).toBe("1.20");
    expect(parseDecimalToMinor("1.20")).toBe(120);
    expect(parseDecimalToMinor("1,20")).toBe(120);
    expect(formatEur(120)).toContain("1,20");
  });

  it("does not treat unknown stock as purchasable", () => {
    expect(purchaseBlockReason(unknown)).toMatch(/наличност/i);
    expect(evaluatePurchase(unknown, { devUnknownStockPurchasable: false }).tracksStock).toBe(true);
  });

  it("allows untracked, DEV unknown-stock override and blocks unavailable without inventing stock", () => {
    expect(evaluatePurchase({ ...unknown, inventory_mode: "untracked" }, { devUnknownStockPurchasable: false })).toMatchObject({
      purchasable: true, tracksStock: false, maxQuantity: 99,
    });
    expect(evaluatePurchase({ ...unknown, inventory_mode: "unavailable" }, { devUnknownStockPurchasable: true }).purchasable).toBe(false);
    expect(evaluatePurchase(unknown, { devUnknownStockPurchasable: true })).toMatchObject({
      purchasable: true, tracksStock: false,
    });
  });

  it("derives content weight only from verified pack or explicit shipping weight", () => {
    expect(contentWeightGrams({ pack_unit: "g", pack_quantity_milli: 2000, shipping_weight_g: null })).toBe(2);
    expect(contentWeightGrams({ pack_unit: "seed", pack_quantity_milli: 25000, shipping_weight_g: null })).toBeNull();
    expect(contentWeightGrams({ pack_unit: "seed", pack_quantity_milli: 25000, shipping_weight_g: 15 })).toBe(15);
  });

  it("concatenates myPOS values in field order", () => {
    expect(concatenateMyposValues({ A: "1", B: "2" })).toBe("1-2");
  });
});
