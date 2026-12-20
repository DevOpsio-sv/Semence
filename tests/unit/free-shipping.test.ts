import { expect, it } from "vitest";
import { customerDeliveryMinor, FREE_SPEEDY_SHIPPING_ABOVE_MINOR } from "../../app/modules/commerce/orders.server.ts";

it("charges Speedy delivery at or below 25 euro and waives it only above 25 euro", () => {
  expect(FREE_SPEEDY_SHIPPING_ABOVE_MINOR).toBe(2500);
  expect(customerDeliveryMinor(2500, 690)).toBe(690);
  expect(customerDeliveryMinor(2499, 690)).toBe(690);
  expect(customerDeliveryMinor(2501, 690)).toBe(0);
  expect(customerDeliveryMinor(4800, 820)).toBe(0);
});
