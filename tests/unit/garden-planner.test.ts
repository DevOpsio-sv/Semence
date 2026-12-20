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
  crop: "Домати",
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

  it("suggests catalogue crops with plant counts even without verified spacing", () => {
    const tomato: VerifiedCrop = {
      ...verified, plantSpacingMm: null, rowSpacingMm: null, seedsPerPack: null,
      sourceUrl: null, verifiedOn: null, packUnit: "seed", packMilli: 25000, priceMinor: 160,
    };
    const pepper: VerifiedCrop = {
      ...tomato, productId: "p2", name: "Пипер", crop: "Пипер/Чушки", packMilli: 20000, priceMinor: 120,
    };
    const r = calculatePlanner({ ...base }, [tomato, pepper]);
    expect(r.ok).toBe(true);
    expect(r.lines.length).toBeGreaterThan(0);
    expect(r.lines.every((line) => (line.plants ?? 0) > 0)).toBe(true);
    expect(r.lines.some((line) => line.packs != null)).toBe(true);
  });

  it("gram packs keep plant counts and do not invent seed totals", () => {
    const gramPack: VerifiedCrop = { ...verified, productId: "g1", seedsPerPack: null, packUnit: "g", packMilli: 2000, priceMinor: null };
    const r = calculatePlanner({ ...base }, [gramPack]);
    expect(r.lines[0].plants).toBe(20);
    expect(r.lines[0].packs).toBeNull();
    expect(r.lines[0].unknowns.join(" ")).toMatch(/грамаж|грам/);
    expect(r.lines[0].unknowns.join(" ")).toMatch(/цена/i);
    expect(r.lines[0].unknowns.join(" ")).toMatch(/Наличността/);
  });

  it("empty catalogue yields no suggestions", () => {
    const r = calculatePlanner({ ...base }, []);
    expect(r.lines).toEqual([]);
    expect(r.notes.join(" ")).toMatch(/няма семена за предложение/);
  });

  it("goal herbs suggests herb crops", () => {
    const herb: VerifiedCrop = {
      ...verified, productId: "h1", name: "Магданоз", crop: "Семена за подправки",
      plantSpacingMm: null, rowSpacingMm: null, sourceUrl: null, verifiedOn: null,
    };
    const tomato: VerifiedCrop = { ...verified, plantSpacingMm: null, rowSpacingMm: null, sourceUrl: null, verifiedOn: null };
    const herb2: VerifiedCrop = { ...herb, productId: "h2", name: "Копър" };
    const herb3: VerifiedCrop = { ...herb, productId: "h3", name: "Босилек" };
    const r = calculatePlanner({ ...base, goal: "подправки" }, [herb, herb2, herb3, tomato]);
    expect(r.lines).toHaveLength(3);
    expect(r.lines.every((line) => line.productId.startsWith("h"))).toBe(true);
    expect(r.lines.some((line) => line.productId === "p1")).toBe(false);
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
    expect(calculatePlanner({ ...base, environment: "" }, []).ok).toBe(true);
    expect(calculatePlanner({ ...base, environment: "луна" }, []).errors.environment).toBeTruthy();
    expect(calculatePlanner({
      ...base, environment: "", season: "", light: "", goal: "", experience: "",
    }, []).ok).toBe(true);
  });
});
