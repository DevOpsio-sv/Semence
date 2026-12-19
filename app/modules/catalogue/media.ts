import { searchKey } from "./public-data.ts";

export type LibraryRole = "verified_cultivar" | "illustrative_crop";
export type LibraryReview = "merchant_confirmed" | "local_preview_cleared" | "requires_merchant_confirmation" | "rejected";

export type LibraryAsset = {
  key: string;
  role: LibraryRole;
  cropKey: string;
  file: string;
  alt: string;
  label: string;
  provenance: string;
  attribution: string;
  licence: string;
  reviewStatus: LibraryReview;
};

const generatedProvenance =
  "Generated illustrative concept asset from the approved P01 local asset library; not a documentary photograph and not evidence of a specific cultivar.";
const generatedLicence =
  "Project-generated illustrative asset; local preview only; merchant confirmation is required before any production use.";
const generatedAttribution = "SEMENCE P01 generated illustrative asset";

function illustrative(key: string, cropKey: string, file: string, alt: string): LibraryAsset {
  return {
    key,
    role: "illustrative_crop",
    cropKey,
    file,
    alt,
    label: "Илюстративна снимка",
    provenance: generatedProvenance,
    attribution: generatedAttribution,
    licence: generatedLicence,
    reviewStatus: "local_preview_cleared",
  };
}

/** Legacy P01 illustrative assets. They remain in the library but are never selected as catalogue photography. */
export const mediaLibrary: readonly LibraryAsset[] = [
  illustrative("tomato", "domati", "tomato.webp", "Илюстративна снимка на домати"),
  illustrative("cucumber", "krastavici", "cucumber.webp", "Илюстративна снимка на краставици"),
  illustrative("legumes", "fasul-bamya-bakla", "beans.webp", "Илюстративна снимка на бобови шушулки"),
  illustrative("melon", "dini", "melon.webp", "Илюстративна снимка на диня и пъпеш"),
  illustrative("roots", "korenoplodni", "roots.webp", "Илюстративна снимка на моркови и репички"),
  illustrative("herbs", "podpravki", "herbs.webp", "Илюстративна снимка на ароматни подправки"),
  illustrative("pepper", "piper", "pepper.webp", "Илюстративна снимка на чушки"),
  illustrative("cabbage", "zele", "cabbage.webp", "Илюстративна снимка на зеле и броколи"),
  illustrative("lettuce", "salati", "lettuce.webp", "Илюстративна снимка на салата"),
  illustrative("corn", "carevica", "corn.webp", "Илюстративна снимка на царевица"),
  illustrative("flowers", "cvetya", "flowers.webp", "Илюстративна снимка на полски цветя"),
];

export type IllustrationInput = { name: string; crop: string | null };
export type IllustrationDecision = { assetKey: string | null; reason: string };

function has(name: string, ...words: string[]) {
  return words.some((word) => name.includes(word));
}

/**
 * Conservative, deterministic crop matching.
 * An illustration is used only when the crop and every explicit colour/shape
 * token in the imported product name agree with the asset. Otherwise the
 * original supplier packaging is retained.
 */
export function classifyIllustration({ name, crop }: IllustrationInput): IllustrationDecision {
  const normalized = searchKey(name);
  const reject = (reason: string): IllustrationDecision => ({ assetKey: null, reason });
  const accept = (assetKey: string, reason: string): IllustrationDecision => ({ assetKey, reason });

  if (crop === "Домати") {
    const conflict = ["черен", "черна", "черно", "шоколад", "оранж", "жълт", "чери", "биволско", "рома", "сан марцано", "чушка", "крушовиден", "гарденерс", "момини сълзи"]
      .find((word) => normalized.includes(word));
    if (conflict) return reject(`tomato_conflict:${conflict}`);
    return accept("tomato", "crop:Домати; red/pink or unrestricted colour and round/beefsteak shape");
  }
  if (crop === "Краставици") {
    if (normalized.includes("голд")) return reject("cucumber_conflict:голд");
    return accept("cucumber", "crop:Краставици; green cucumber shape");
  }
  if (crop === "Кореноплодни") {
    if (has(normalized, "моркови")) {
      const conflict = ["жълти", "кръгли"].find((word) => normalized.includes(word));
      if (conflict) return reject(`carrot_conflict:${conflict}`);
      return accept("roots", "crop:Кореноплодни; long orange carrot shown");
    }
    if (has(normalized, "репички")) {
      if (has(normalized, "френска закуска", "чбо")) return reject("radish_conflict:elongated_or_bicolour");
      return accept("roots", "crop:Кореноплодни; round red radish shown");
    }
    return reject("root_crop_not_depicted");
  }
  if (crop === "Пипер/Чушки") {
    const hot = ["люти", "халапеньо"].find((word) => normalized.includes(word));
    if (hot) return reject(`pepper_conflict:${hot}`);
    if (has(normalized, "камби", "камба")) {
      return accept("pepper", "crop:Пипер/Чушки; blocky bell pepper shape");
    }
    return reject("pepper_shape_not_depicted");
  }
  if (crop === "Дини, пъпеши и тикви") {
    if (has(normalized, "диня", "пъпеш")) return accept("melon", "crop:Дини, пъпеши и тикви; watermelon or melon shown");
    return reject("pumpkin_not_depicted");
  }
  if (crop === "Фасул Бамя Бакла") {
    return accept("legumes", "crop:Фасул Бамя Бакла; bean, okra or broad-bean legumes");
  }
  if (crop === "Зеле") {
    if (normalized.includes("броколи")) return accept("cabbage", "crop:Зеле; broccoli shown");
    if (normalized.includes("зеле")) {
      const conflict = ["червено", "брюселско"].find((word) => normalized.includes(word));
      if (conflict) return reject(`cabbage_conflict:${conflict}`);
      return accept("cabbage", "crop:Зеле; green cabbage shown");
    }
    return reject("brassica_not_depicted");
  }
  if (crop === "Царевица") {
    if (normalized.includes("пуканки")) return reject("corn_conflict:popcorn");
    return accept("corn", "crop:Царевица; yellow sweet corn shown");
  }
  if (crop === "Семена за подправки") {
    const herb = ["босилек", "магданоз", "копър"].find((word) => normalized.includes(word));
    if (herb) return accept("herbs", `crop:Семена за подправки; ${herb} shown`);
    return reject("herb_not_depicted");
  }
  if (normalized.startsWith("салата ")) {
    return accept("lettuce", "name:Салата; green lettuce shown");
  }
  return reject("no_conservative_crop_illustration_match");
}

export function matchIllustration(input: IllustrationInput) {
  return classifyIllustration(input).assetKey;
}

export function packagingRole(position: number): "packaging_front" | "packaging_back" | "packaging_gallery" {
  if (position === 0) return "packaging_front";
  if (position === 1) return "packaging_back";
  return "packaging_gallery";
}

export type LibrarySelection = {
  assetKey: string;
  role: LibraryRole;
  reviewStatus: LibraryReview;
  cropKey?: string | null;
};

export type PackagingSelection = {
  role: "packaging_front" | "packaging_back" | "packaging_gallery";
};

export type PrimaryMedia =
  | { type: "library"; assetKey: string; role: "verified_cultivar" | "illustrative_crop" }
  | { type: "packaging"; role: "packaging_front" | "packaging_back" | "packaging_gallery" }
  | { type: "fallback"; role: "fallback" };

export function libraryVisible(status: LibraryReview) {
  return status === "merchant_confirmed" || status === "local_preview_cleared";
}

/**
 * Selection order:
 * 1. authorized verified cultivar photograph (merchant-confirmed or local-preview-cleared);
 * 2. branded fallback — packaging is never the primary catalogue image.
 */
export function choosePrimaryMedia(mapped: LibrarySelection[], _packaging: PackagingSelection[] = []): PrimaryMedia {
  const visible = mapped.filter((item) => libraryVisible(item.reviewStatus));
  const verified = visible.find((item) => item.role === "verified_cultivar");
  if (verified) return { type: "library", assetKey: verified.assetKey, role: "verified_cultivar" };
  return { type: "fallback", role: "fallback" };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Removes a trailing package quantity only when it agrees with the structured
 * pack fields imported from the source. The original product name is never
 * changed in the database or in metadata.
 */
export function displayName(name: string, unit: string | null, milli: number | null) {
  let stripped = name;
  if (unit && milli !== null) {
    const numbers = (value: number) => {
      const formatted = new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 3 }).format(value);
      return [...new Set([formatted, formatted.replace(",", ".")])].map(escapeRegex);
    };
    const patterns: RegExp[] = [];
    if (unit === "g" || unit === "kg") {
      const grams = unit === "g" ? milli / 1000 : milli;
      const kilograms = unit === "g" ? milli / 1_000_000 : milli / 1000;
      patterns.push(new RegExp(`\\s*[–—-]?\\s*(?:${numbers(grams).join("|")})\\s*(?:гр|г|g)\\.?\\s*$`, "iu"));
      patterns.push(new RegExp(`\\s*[–—-]?\\s*(?:${numbers(kilograms).join("|")})\\s*(?:кг|kg)\\.?\\s*$`, "iu"));
    } else if (unit === "seed") {
      const qty = `(?:${numbers(milli / 1000).join("|")})`;
      patterns.push(new RegExp(`\\s*[–—-]?\\s*${qty}\\s*(?:бр\\.?\\s*)?сем(?:\\.|ена|ен)?\\s*$`, "iu"));
    } else if (unit === "piece") {
      const qty = `(?:${numbers(milli / 1000).join("|")})`;
      patterns.push(new RegExp(`\\s*[–—-]?\\s*${qty}\\s*бр\\.?\\s*$`, "iu"));
    }
    const pattern = patterns.find((candidate) => candidate.test(name));
    if (pattern) stripped = name.replace(pattern, "");
  }
  const tidy = stripped.replace(/\s+/g, " ").replace(/[\s–—-]+$/u, "").trim();
  return tidy || name;
}
