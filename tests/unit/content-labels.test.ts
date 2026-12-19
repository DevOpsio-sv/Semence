import { describe, expect, it } from "vitest";
import { slugify, monthName } from "../../app/modules/content/labels";

describe("content labels", () => {
  it("slugifies Bulgarian titles deterministically", () => {
    expect(slugify("Пролетна подготовка на почвата")).toBe("proletna-podgotovka-na-pochvata");
    expect(slugify("  Hello -- World  ")).toBe("hello-world");
  });
  it("maps month names", () => {
    expect(monthName(1)).toBe("януари");
    expect(monthName(12)).toBe("декември");
  });
});
