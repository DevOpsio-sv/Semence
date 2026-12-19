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

export function calculatePlanner(input: PlannerInput, crops: VerifiedCrop[]): PlannerResult {
  const errors: Record<string,string> = {};
  const notes: string[] = [];
  const pathPercent = Number.isInteger(input.pathPercent) && input.pathPercent >= 0 && input.pathPercent <= 60 ? input.pathPercent : 15;
  if (pathPercent !== input.pathPercent) errors.pathPercent = 'Избери валиден процент за пътеки (0–60).';
  if (!envs.some((v) => v === input.environment)) errors.environment = 'Избери среда.';
  if (!seasons.some((v) => v === input.season)) errors.season = 'Избери сезон.';
  if (!lights.some((v) => v === input.light)) errors.light = 'Избери осветеност.';
  if (!goals.some((v) => v === input.goal)) errors.goal = 'Избери цел.';
  if (!experiences.some((v) => v === input.experience)) errors.experience = 'Избери опит.';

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
    const verified = crops.filter(c => c.plantSpacingMm && c.rowSpacingMm && c.sourceUrl && c.verifiedOn);
    if (verified.length === 0) {
      notes.push('Няма потвърдени данни за разстояние/семена с източник и дата на проверка. Затова калкулаторът не дава препоръки за брой растения или пакети и не използва непроверени cultivation_candidate данни.');
      insufficientVerifiedData = true;
    } else {
      insufficientVerifiedData = false;
      for (const c of verified.slice(0, 8)) {
        const unknowns: string[] = [];
        const areaMm2 = plantingAreaM2 * 1_000_000;
        const perPlantMm2 = c.plantSpacingMm! * c.rowSpacingMm!;
        const plants = perPlantMm2 > 0 ? Math.floor(areaMm2 / perPlantMm2) : null;
        let packs: number | null = null;
        if (plants == null) unknowns.push('Не може да се изчисли брой растения.');
        if (c.seedsPerPack && plants != null) packs = Math.ceil(plants / c.seedsPerPack);
        else if (c.packUnit === 'piece' && c.packMilli && plants != null) packs = Math.ceil(plants / (c.packMilli / 1000));
        else if (c.packUnit === 'g' || c.packUnit === 'kg') unknowns.push('Броят семена не се извежда от грамаж; нужен е проверен seeds_per_pack.');
        else unknowns.push('Липсва проверено количество семена в пакет.');

        let lineCostMinor: number | null = null;
        if (c.priceMinor != null && packs != null) lineCostMinor = c.priceMinor * packs;
        else if (c.priceMinor == null) unknowns.push('Липсва цена.');
        else if (packs == null) unknowns.push('Липсва брой пакети за цена.');

        if (!c.stockKnown) unknowns.push('Наличността е неизвестна (няма потвърден складов запис).');
        if (lineCostMinor != null) totalKnownCostMinor = (totalKnownCostMinor ?? 0) + lineCostMinor;
        lines.push({
          productId: c.productId, name: c.name, path: c.slugPath,
          reason: 'Потвърдени данни за разстояние от каталог.',
          plants, packs, lineCostMinor, priceMinor: c.priceMinor,
          stockAvailable: c.stockAvailable, stockKnown: c.stockKnown,
          unknowns,
          provenance: `Източник: ${c.sourceUrl}; проверено на ${c.verifiedOn}.`,
        });
      }
    }
    if (budgetMinor != null && totalKnownCostMinor != null) {
      // ok
    } else if (budgetMinor != null && totalKnownCostMinor == null) {
      notes.push('Бюджетът е зададен, но общата цена не може да бъде изчислена, защото липсват проверени данни за пакети/цени.');
    }
  }

  const budgetExceeded = budgetMinor != null && totalKnownCostMinor != null && totalKnownCostMinor > budgetMinor;
  const budgetRemainingMinor = budgetMinor != null && totalKnownCostMinor != null ? budgetMinor - totalKnownCostMinor : null;
  if (budgetExceeded && budgetRemainingMinor != null) notes.push(`Бюджетът е надвишен с ${Math.abs(budgetRemainingMinor) / 100} EUR. Оценката не е скрита и не е автоматично намалявана.`);

  return { ok, errors, input: { ...input, pathPercent }, grossAreaM2, pathPercent, plantingAreaM2, lines, totalKnownCostMinor, budgetMinor, budgetRemainingMinor, budgetExceeded, insufficientVerifiedData, notes };
}

