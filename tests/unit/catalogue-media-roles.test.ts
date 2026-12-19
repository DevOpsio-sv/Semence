import { describe, expect, it } from "vitest";
import {
  choosePrimaryMedia, displayName, libraryVisible, packagingRole, type LibrarySelection,
} from "../../app/modules/catalogue/media.ts";
import { photoByProduct, sourcedPhotos } from "../../app/modules/catalogue/photography.ts";

describe("SEM-P02C authentic cultivar photography", () => {
  it("registers sourced photographs as unique verified-cultivar keys without sharing a crop generic", () => {
    expect(sourcedPhotos.length).toBeGreaterThan(0);
    expect(new Set(sourcedPhotos.map((photo) => photo.key)).size).toBe(sourcedPhotos.length);
    expect(new Set(sourcedPhotos.map((photo) => photo.commonsTitle)).size).toBe(sourcedPhotos.length);
    for (const photo of sourcedPhotos) {
      expect(photo.key).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(photo.commonsTitle.startsWith("File:")).toBe(true);
      expect(photo.productIds.length).toBeGreaterThan(0);
      expect(photo.matchReason).toMatch(/Wikimedia Commons/i);
    }
    expect(photoByProduct().get("wc:1016")?.key).toBe("tomato-black-krim");
    expect(photoByProduct().get("wc:330")?.key).toBe("tomato-san-marzano");
    expect(photoByProduct().get("wc:1280")?.key).toBe("cucumber-gherkin");
    expect(photoByProduct().get("wc:1257")?.key).toBe("bean-green");
    expect(photoByProduct().size).toBe(173);
  });

  it("maps unnamed basil and thyme listings to the same species photograph and maps remaining hybrids to closest crop photographs", () => {
    expect(photoByProduct().get("wc:910")?.key).toBe("basil");
    expect(photoByProduct().get("wc:504")?.key).toBe("basil");
    expect(photoByProduct().get("wc:914")?.key).toBe("thyme");
    expect(photoByProduct().get("wc:904")?.key).toBe("thyme");
    expect(photoByProduct().get("wc:1277")?.key).toBe("tomato-red-round");
    expect(photoByProduct().get("wc:1007")?.key).toBe("tomato-red-round");
    expect(photoByProduct().get("wc:546")?.key).toBe("cucumber-slicer");
  });

  it("derives packaging roles from source position", () => {
    expect(packagingRole(0)).toBe("packaging_front");
    expect(packagingRole(1)).toBe("packaging_back");
    expect(packagingRole(2)).toBe("packaging_gallery");
    expect(packagingRole(9)).toBe("packaging_gallery");
  });

  it("selects only authorized cultivar photographs as primary media and never packaging or illustrations", () => {
    const packaging = [{ role: "packaging_front" as const }];
    const illustrative: LibrarySelection = {
      assetKey: "tomato", role: "illustrative_crop", reviewStatus: "local_preview_cleared",
    };
    const verified: LibrarySelection = {
      assetKey: "tomato-roma", role: "verified_cultivar", reviewStatus: "local_preview_cleared",
    };
    expect(choosePrimaryMedia([illustrative, verified], packaging)).toEqual({
      type: "library", assetKey: "tomato-roma", role: "verified_cultivar",
    });
    expect(choosePrimaryMedia([illustrative], packaging)).toEqual({ type: "fallback", role: "fallback" });
    expect(choosePrimaryMedia([{ ...verified, reviewStatus: "requires_merchant_confirmation" }], packaging))
      .toEqual({ type: "fallback", role: "fallback" });
    expect(choosePrimaryMedia([], packaging)).toEqual({ type: "fallback", role: "fallback" });
    expect(choosePrimaryMedia([], [])).toEqual({ type: "fallback", role: "fallback" });
    expect(libraryVisible("local_preview_cleared")).toBe(true);
    expect(libraryVisible("merchant_confirmed")).toBe(true);
    expect(libraryVisible("requires_merchant_confirmation")).toBe(false);
    expect(libraryVisible("rejected")).toBe(false);
  });

  it("strips only a safely separable trailing pack quantity from display titles", () => {
    expect(displayName("Домати Прекос F1 25бр. сем.", "seed", 25000)).toBe("Домати Прекос F1");
    expect(displayName("Краставици Корнишони Левина F1 – 2гр.", "g", 2000))
      .toBe("Краставици Корнишони Левина F1");
    expect(displayName("Домати Черен 0,2гр.", "g", 200)).toBe("Домати Черен");
    expect(displayName("Фасул Маркони 40 гр.", "g", 40000)).toBe("Фасул Маркони");
    expect(displayName("Зелен Фасул ЛОДИ 40гр", "g", 40000)).toBe("Зелен Фасул ЛОДИ");
    expect(displayName("Салата Лоло Бионда 1.5гр.", "g", 1500)).toBe("Салата Лоло Бионда");
    expect(displayName("Броколи Маратон хоби 60бр сем", "seed", 60000)).toBe("Броколи Маратон хоби");
    expect(displayName("Грах Ран 1 200гр.", "g", 200000)).toBe("Грах Ран 1");
    expect(displayName("Цвете Хризантема микс", null, null)).toBe("Цвете Хризантема микс");
    expect(displayName("Домати Розамакс", "g", 1500)).toBe("Домати Розамакс");
    expect(displayName("Фасул Джина 50гр.", "g", 40000)).toBe("Фасул Джина 50гр.");
    expect(displayName("Домати 15гр.", "g", 1500)).toBe("Домати 15гр.");
    expect(displayName("Домати 15гр.", "g", 15000)).toBe("Домати");
    expect(displayName("Фасул 500 гр.", "g", 500000)).toBe("Фасул");
    expect(displayName("Фасул 0,5 кг.", "kg", 500)).toBe("Фасул");
    expect(displayName("Фасул 500 гр.", "kg", 500)).toBe("Фасул");
    expect(displayName("Домати 500 гр.", "g", 500)).toBe("Домати 500 гр.");
  });
});
