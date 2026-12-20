import { describe, expect, it } from "vitest";
import { calculatePlanner, type VerifiedCrop } from "../../app/modules/garden-planner/planner";

const base = {
  mode: "area" as const,
  areaM2: "6",
  lengthM: "",
  widthM: "",
  pathPercent: 0,
  budgetEur: "",
  environment: "двор",
  season: "пролет",
  light: "пълно слънце",
  goal: "зеленчуци",
  experience: "начинаещ",
};

const verified: VerifiedCrop = {
  productId: "p1",
  name: "Домат",
  slugPath: "/produkt/domat",
  priceMinor: 200,
  packUnit: "seed",
  packMilli: 10000,
  stockAvailable: null,
  stockKnown: false,
  plantSpacingMm: 500,
  rowSpacingMm: 600,
  seedsPerPack: 20,
  sourceUrl: "https://example.com",
  verifiedOn: "2026-12-18",
};

describe("garden planner", () => {
  it("area vs dimensions equivalence including decimals", () => {
    const a = calculatePlanner({ ...base, mode: "area", areaM2: "6" }, []);
    const b = calculatePlanner({ ...base, mode: "dimensions", areaM2: "", lengthM: "2", widthM: "3" }, []);
    expect(a.grossAreaM2).toBe(6);
    expect(b.grossAreaM2).toBe(6);
    expect(a.plantingAreaM2).toBe(6);
    expect(b.plantingAreaM2).toBe(6);
    const c = calculatePlanner({ ...base, mode: "dimensions", lengthM: "2.5", widthM: "1.2" }, []);
    expect(c.grossAreaM2).toBe(3);
  });

  it("path allocation reduces planting area", () => {
    const r = calculatePlanner({ ...base, pathPercent: 20 }, []);
    expect(r.grossAreaM2).toBe(6);
    expect(r.plantingAreaM2).toBe(4.8);
  });

  it("missing spacing/pack/gram pack/price/unknown stock are reported", () => {
    const crops: VerifiedCrop[] = [
      { ...verified, plantSpacingMm: null, rowSpacingMm: null, seedsPerPack: null, sourceUrl: null, verifiedOn: null },
    ];
    const r = calculatePlanner({ ...base }, crops);
    expect(r.insufficientVerifiedData).toBe(true);
    expect(r.lines).toHaveLength(0);

    const gramPack: VerifiedCrop = { ...verified, productId: "g1", seedsPerPack: null, packUnit: "g", packMilli: 2000, priceMinor: null };
    const r2 = calculatePlanner({ ...base }, [gramPack]);
    expect(r2.lines[0].packs).toBeNull();
    expect(r2.lines[0].unknowns.join(" ")).toMatch(/грамаж/);
    expect(r2.lines[0].unknowns.join(" ")).toMatch(/цена/i);
    expect(r2.lines[0].unknowns.join(" ")).toMatch(/Наличността/);
  });

  it("unverified candidates are ignored (no verified profiles => no lines)", () => {
    const r = calculatePlanner({ ...base }, []);
    expect(r.insufficientVerifiedData).toBe(true);
    expect(r.lines).toEqual([]);
    expect(r.notes.join(" ")).toMatch(/не дава препоръки за брой растения или пакети/);
  });

  it("insufficient budget is shown and not hidden", () => {
    const r = calculatePlanner({ ...base, budgetEur: "1" }, [verified]);
    // 6 m2 / (0.5m*0.6m)=20 plants; 20 seeds/pack => 1 pack; 1*200 stotinki = 200
    expect(r.totalKnownCostMinor).toBe(200);
    expect(r.budgetMinor).toBe(100);
    expect(r.budgetExceeded).toBe(true);
    expect(r.budgetRemainingMinor).toBe(-100);
  });

  it("stock change between calculations is reflected", () => {
    const unknown = calculatePlanner({ ...base }, [verified]);
    expect(unknown.lines[0].stockKnown).toBe(false);
    const known = calculatePlanner({ ...base }, [{ ...verified, stockKnown: true, stockAvailable: 3 }]);
    expect(known.lines[0].stockKnown).toBe(true);
    expect(known.lines[0].stockAvailable).toBe(3);
  });

  it("invalid/empty/negative inputs return errors", () => {
    expect(calculatePlanner({ ...base, areaM2: "" }, []).ok).toBe(false);
    expect(calculatePlanner({ ...base, areaM2: "-1" }, []).errors.areaM2).toBeTruthy();
    expect(calculatePlanner({ ...base, areaM2: "0" }, []).errors.areaM2).toBeTruthy();
    expect(calculatePlanner({ ...base, mode: "dimensions", lengthM: "-2", widthM: "3" }, []).errors.lengthM).toBeTruthy();
    expect(calculatePlanner({ ...base, environment: "" }, []).errors.environment).toBeTruthy();
  });
});
