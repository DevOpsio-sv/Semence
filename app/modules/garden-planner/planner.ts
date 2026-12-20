export type PlannerInput = {
  mode: 'area' | 'dimensions';
  areaM2?: string;
  lengthM?: string;
  widthM?: string;
  pathPercent: number; // 0-60 integer percent
  budgetEur?: string;
  environment: string;
  season: string;
  light: string;
  goal: string;
  experience: string;
};

export type VerifiedCrop = {
  productId: string;
  name: string;
  slugPath: string;
  crop?: string | null;
  priceMinor: number | null;
  packUnit: string | null;
  packMilli: number | null;
  stockAvailable: number | null; // null = unknown
  stockKnown: boolean;
  plantSpacingMm: number | null;
  rowSpacingMm: number | null;
  seedsPerPack: number | null;
  sourceUrl: string | null;
  verifiedOn: string | null;
};

export type PlannerLine = {
  productId: string;
  name: string;
  path: string;
  reason: string;
  plants: number | null;
  packs: number | null;
  lineCostMinor: number | null;
  priceMinor: number | null;
  stockAvailable: number | null;
  stockKnown: boolean;
  unknowns: string[];
  provenance: string | null;
  shareAreaM2: number | null;
  plantSpacingCm: number | null;
  rowSpacingCm: number | null;
};

export type PlannerResult = {
  ok: boolean;
  errors: Record<string, string>;
  input: PlannerInput;
  grossAreaM2: number | null;
  pathPercent: number;
  plantingAreaM2: number | null;
  lines: PlannerLine[];
  totalKnownCostMinor: number | null;
  budgetMinor: number | null;
  budgetRemainingMinor: number | null;
  budgetExceeded: boolean;
  insufficientVerifiedData: boolean;
  notes: string[];
};

const envs = ['балкон', 'тераса', 'двор', 'лехи', 'оранжерия'] as const;
const seasons = ['пролет', 'лято', 'есен', 'зима'] as const;
const lights = ['пълно слънце', 'полусянка', 'сянка'] as const;
const goals = ['зеленчуци', 'подправки', 'цветя', 'смесено'] as const;
const experiences = ['начинаещ', 'среден', 'напреднал'] as const;
export const plannerOptions = { envs, seasons, lights, goals, experiences };

export const goalCategory: Record<string, string | undefined> = {
  зеленчуци: 'zelenchuci',
  подправки: 'podpravki',
  цветя: 'cvetya',
  смесено: undefined,
};

const planningSpacingCm: Record<string, readonly [number, number]> = {
  'Домати': [50, 70],
  'Пипер/Чушки': [40, 60],
  'Краставици': [40, 100],
  'Патладжан': [50, 70],
  'Тиквички': [80, 100],
  'Дини, пъпеши и тикви': [100, 150],
  'Зеле': [40, 50],
  'Кореноплодни': [8, 25],
  'Листни зеленчуци': [20, 30],
  'Праз лук': [15, 30],
  'Грах': [8, 40],
  'Фасул Бамя Бакла': [10, 40],
  'Царевица': [25, 70],
  'Семена за подправки': [15, 25],
  'Семена за цветя': [25, 30],
};

const goalCrops: Record<string, readonly string[]> = {
  зеленчуци: ['Домати', 'Пипер/Чушки', 'Краставици', 'Тиквички', 'Листни зеленчуци', 'Фасул Бамя Бакла'],
  подправки: ['Семена за подправки'],
  цветя: ['Семена за цветя'],
  смесено: ['Домати', 'Краставици', 'Пипер/Чушки', 'Семена за подправки', 'Листни зеленчуци'],
};

const compactCrops = new Set(['Семена за подправки', 'Листни зеленчуци', 'Пипер/Чушки', 'Семена за цветя', 'Домати', 'Кореноплодни']);
const winterCrops = ['Семена за подправки', 'Листни зеленчуци', 'Кореноплодни', 'Зеле'];

function parseDecimal(input: string | undefined): number | null {
  if (input == null) return null;
  const s = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
  return n;
}

function round3(n: number) { return Math.round(n * 1000) / 1000; }
function toMinor(eur: number) { return Math.round(eur * 100); }
function cmFromMm(mm: number) { return Math.round(mm) / 10; }

function optionalChoice(value: string, allowed: readonly string[], key: string, message: string, errors: Record<string, string>) {
  if (!value) return;
  if (!allowed.some((item) => item === value)) errors[key] = message;
}

function packSeedCount(crop: VerifiedCrop): number | null {
  if (crop.seedsPerPack && crop.seedsPerPack > 0) return crop.seedsPerPack;
  if ((crop.packUnit === 'seed' || crop.packUnit === 'piece') && crop.packMilli && crop.packMilli > 0) {
    const count = crop.packMilli / 1000;
    if (Number.isInteger(count) && count > 0) return count;
  }
  return null;
}

function verifiedSpacing(crop: VerifiedCrop) {
  return Boolean(crop.plantSpacingMm && crop.rowSpacingMm && crop.sourceUrl && crop.verifiedOn);
}

function spacingFor(crop: VerifiedCrop): { plantMm: number; rowMm: number; verified: boolean } {
  if (verifiedSpacing(crop)) {
    return { plantMm: crop.plantSpacingMm!, rowMm: crop.rowSpacingMm!, verified: true };
  }
  const pair = (crop.crop && planningSpacingCm[crop.crop]) || [30, 40];
  return { plantMm: pair[0] * 10, rowMm: pair[1] * 10, verified: false };
}

function compareProducts(a: VerifiedCrop, b: VerifiedCrop) {
  const seedA = a.packUnit === 'seed' || a.packUnit === 'piece' ? 0 : 1;
  const seedB = b.packUnit === 'seed' || b.packUnit === 'piece' ? 0 : 1;
  if (seedA !== seedB) return seedA - seedB;
  const priceA = a.priceMinor ?? Number.POSITIVE_INFINITY;
  const priceB = b.priceMinor ?? Number.POSITIVE_INFINITY;
  if (priceA !== priceB) return priceA - priceB;
  const name = a.name.localeCompare(b.name, 'bg');
  if (name !== 0) return name;
  return a.productId.localeCompare(b.productId);
}

function suggestedGroups(input: PlannerInput): string[] {
  const compact = input.environment === 'балкон' || input.environment === 'тераса';
  let groups = [...(goalCrops[input.goal] ?? goalCrops['смесено'])];
  if (input.season === 'зима' && (!input.goal || input.goal === 'смесено' || input.goal === 'зеленчуци')) {
    groups = winterCrops.filter((crop) => !input.goal || input.goal === 'смесено' || input.goal === 'зеленчуци' || groups.includes(crop));
    if (input.goal === 'зеленчуци') groups = ['Листни зеленчуци', 'Кореноплодни', 'Зеле', 'Праз лук'];
  }
  if (compact) groups = groups.filter((crop) => compactCrops.has(crop));
  if (groups.length === 0) groups = compact ? ['Семена за подправки', 'Листни зеленчуци', 'Пипер/Чушки'] : [...goalCrops['смесено']];
  return groups;
}

function canFit(crop: VerifiedCrop, shareAreaM2: number) {
  const spacing = spacingFor(crop);
  return Math.floor((shareAreaM2 * 1_000_000) / (spacing.plantMm * spacing.rowMm)) >= 1;
}

function pickSuggestions(input: PlannerInput, crops: VerifiedCrop[], plantingAreaM2: number): VerifiedCrop[] {
  const limit = plantingAreaM2 < 2 ? 2 : 3;
  const groups = suggestedGroups(input);
  const picked: VerifiedCrop[] = [];
  const used = new Set<string>();
  const share = plantingAreaM2 / limit;

  const tryPick = (candidate: VerifiedCrop | undefined) => {
    if (!candidate || used.has(candidate.productId) || picked.length >= limit) return;
    if (!canFit(candidate, share) && !(picked.length === 0 && canFit(candidate, plantingAreaM2))) return;
    picked.push(candidate);
    used.add(candidate.productId);
  };

  for (const group of groups) {
    tryPick(crops.filter((crop) => crop.crop === group && !used.has(crop.productId)).sort(compareProducts)[0]);
  }

  if (picked.length < limit) {
    const preferred = crops
      .filter((crop) => crop.crop && groups.includes(crop.crop) && !used.has(crop.productId))
      .sort(compareProducts);
    for (const crop of preferred) tryPick(crop);
  }

  if (picked.length === 0) {
    for (const crop of [...crops].sort(compareProducts)) tryPick(crop);
  }
  return picked;
}

function lineFromCrop(crop: VerifiedCrop, plantingAreaM2: number): PlannerLine {
  const unknowns: string[] = [];
  const spacing = spacingFor(crop);
  const areaMm2 = plantingAreaM2 * 1_000_000;
  const plants = Math.floor(areaMm2 / (spacing.plantMm * spacing.rowMm));
  const seeds = packSeedCount(crop);
  let packs: number | null = null;
  if (plants < 1) unknowns.push('Площта е твърде малка за тази култура.');
  if (seeds && plants > 0) packs = Math.ceil(plants / seeds);
  else if (crop.packUnit === 'g' || crop.packUnit === 'kg') unknowns.push('Броят семена не се извежда от грамаж; в пакета няма посочен брой семена.');
  else unknowns.push('Липсва брой семена в пакет.');

  let lineCostMinor: number | null = null;
  if (crop.priceMinor != null && packs != null) lineCostMinor = crop.priceMinor * packs;
  else if (crop.priceMinor == null) unknowns.push('Липсва цена.');
  else if (packs == null) unknowns.push('Липсва брой пакети за цена.');

  if (!crop.stockKnown) unknowns.push('Наличността е неизвестна (няма потвърден складов запис).');

  return {
    productId: crop.productId, name: crop.name, path: crop.slugPath,
    reason: spacing.verified ? 'Предложение с потвърдени разстояния от каталога.' : 'Предложение с ориентировъчни разстояния за планиране.',
    plants: plants > 0 ? plants : null,
    packs, lineCostMinor, priceMinor: crop.priceMinor,
    stockAvailable: crop.stockAvailable, stockKnown: crop.stockKnown,
    unknowns,
    provenance: spacing.verified ? `Източник: ${crop.sourceUrl}; проверено на ${crop.verifiedOn}.` : 'Ориентировъчни разстояния за планиране на лехата.',
    shareAreaM2: plantingAreaM2,
    plantSpacingCm: cmFromMm(spacing.plantMm),
    rowSpacingCm: cmFromMm(spacing.rowMm),
  };
}

export function calculatePlanner(input: PlannerInput, crops: VerifiedCrop[]): PlannerResult {
  const errors: Record<string, string> = {};
  const notes: string[] = [];
  const pathPercent = Number.isInteger(input.pathPercent) && input.pathPercent >= 0 && input.pathPercent <= 60 ? input.pathPercent : 15;
  if (pathPercent !== input.pathPercent) errors.pathPercent = 'Избери валиден процент за пътеки (0–60).';
  optionalChoice(input.environment, envs, 'environment', 'Избери среда.', errors);
  optionalChoice(input.season, seasons, 'season', 'Избери сезон.', errors);
  optionalChoice(input.light, lights, 'light', 'Избери осветеност.', errors);
  optionalChoice(input.goal, goals, 'goal', 'Избери цел.', errors);
  optionalChoice(input.experience, experiences, 'experience', 'Избери опит.', errors);

  let grossAreaM2: number | null = null;
  if (input.mode === 'area') {
    const a = parseDecimal(input.areaM2);
    if (a == null) errors.areaM2 = 'Въведи положителна площ в m² (пример: 6 или 6.5).';
    else grossAreaM2 = round3(a);
  } else if (input.mode === 'dimensions') {
    const l = parseDecimal(input.lengthM);
    const w = parseDecimal(input.widthM);
    if (l == null) errors.lengthM = 'Въведи положителна дължина в метри.';
    if (w == null) errors.widthM = 'Въведи положителна ширина в метри.';
    if (l != null && w != null) grossAreaM2 = round3(l * w);
  } else {
    errors.mode = 'Избери начин на въвеждане.';
  }

  let budgetMinor: number | null = null;
  if (input.budgetEur && input.budgetEur.trim()) {
    const b = parseDecimal(input.budgetEur);
    if (b == null) errors.budgetEur = 'Въведи валиден бюджет в EUR.';
    else budgetMinor = toMinor(b);
  }

  const plantingAreaM2 = grossAreaM2 == null ? null : round3(grossAreaM2 * (100 - pathPercent) / 100);
  const ok = Object.keys(errors).length === 0 && grossAreaM2 != null;
  const lines: PlannerLine[] = [];
  let totalKnownCostMinor: number | null = null;
  let insufficientVerifiedData = true;

  if (ok && grossAreaM2 != null && plantingAreaM2 != null) {
    notes.push(`Брутна площ: ${grossAreaM2} m². Пътеки/достъп: ${pathPercent}%. Площ за засаждане: ${plantingAreaM2} m².`);
    notes.push('Резултатите са ориентировъчни оценки за площ и количества. Това не е агрономическа гаранция за добив, покълване или успех.');
    const suggestions = pickSuggestions(input, crops, plantingAreaM2);
    if (suggestions.length === 0) {
      notes.push('В каталога няма семена за предложение към тази градина.');
    } else {
      insufficientVerifiedData = suggestions.every((crop) => !verifiedSpacing(crop));
      const share = round3(plantingAreaM2 / suggestions.length);
      if (suggestions.length > 1) notes.push(`Площта за засаждане е разделена между ${suggestions.length} предложения.`);
      for (const crop of suggestions) {
        const line = lineFromCrop(crop, share);
        if (line.lineCostMinor != null) totalKnownCostMinor = (totalKnownCostMinor ?? 0) + line.lineCostMinor;
        lines.push(line);
      }
    }
    if (budgetMinor != null && totalKnownCostMinor == null) {
      notes.push('Бюджетът е зададен, но общата цена не може да бъде изчислена, защото липсват данни за пакети/цени.');
    }
  }

  const budgetExceeded = budgetMinor != null && totalKnownCostMinor != null && totalKnownCostMinor > budgetMinor;
  const budgetRemainingMinor = budgetMinor != null && totalKnownCostMinor != null ? budgetMinor - totalKnownCostMinor : null;
  if (budgetExceeded && budgetRemainingMinor != null) notes.push(`Бюджетът е надвишен с ${Math.abs(budgetRemainingMinor) / 100} EUR. Оценката не е скрита и не е автоматично намалявана.`);

  return { ok, errors, input: { ...input, pathPercent }, grossAreaM2, pathPercent, plantingAreaM2, lines, totalKnownCostMinor, budgetMinor, budgetRemainingMinor, budgetExceeded, insufficientVerifiedData, notes };
}
