import { Form, Link, useLocation } from "react-router";
import type { Route } from "./+types/garden-planner";
import { PlannerScroll } from "../components/PlannerScroll";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { formatEur } from "../modules/commerce/money";
import { calculatePlanner, goalCategory, plannerOptions, type PlannerInput, type VerifiedCrop } from "../modules/garden-planner/planner";
import "../styles/catalogue.css";

export function meta() {
  return [
    { title: "Градински планировчик — Семенце" },
    { name: "description", content: "Въведи площта и виж предложения за растения и пакети семена." },
  ];
}
export function headers(): HeadersInit { return htmlSecurityHeaders(); }

function readPathPercent(value: string | null) {
  if (value == null || value === "") return 15;
  const n = Number(value);
  return Number.isInteger(n) ? n : 15;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const sp = url.searchParams;
  const hasInput = sp.has("mode") || sp.has("areaM2") || sp.has("lengthM") || sp.has("widthM") || sp.has("budgetEur");
  const input: PlannerInput = {
    mode: sp.get("mode") === "dimensions" ? "dimensions" : "area",
    areaM2: sp.get("areaM2") ?? "",
    lengthM: sp.get("lengthM") ?? "",
    widthM: sp.get("widthM") ?? "",
    pathPercent: readPathPercent(sp.get("pathPercent")),
    budgetEur: sp.get("budgetEur") ?? "",
    environment: sp.get("environment") ?? "",
    season: sp.get("season") ?? "",
    light: sp.get("light") ?? "",
    goal: sp.get("goal") ?? "",
    experience: sp.get("experience") ?? "",
  };
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env | undefined;
  let crops: VerifiedCrop[] = [];
  if (env?.DB) {
    const { results } = await env.DB.prepare(`
      SELECT p.id as product_id, p.name, p.crop, url.path,
             r.price_minor, r.pack_unit, r.pack_milli,
             cp.plant_spacing_mm, cp.row_spacing_mm, cp.seeds_per_pack, cp.source_url, cp.verified_on,
             b.available_units, CASE WHEN b.sku IS NULL THEN 0 ELSE 1 END as stock_known
      FROM catalogue_products p
      JOIN catalogue_public_review r ON r.product_id = p.id
      JOIN catalogue_public_paths url ON url.product_id = p.id
      LEFT JOIN catalogue_variants v ON v.product_id = p.id
      LEFT JOIN catalogue_cultivation_profiles cp ON cp.sku = v.sku
      LEFT JOIN inventory_balances b ON b.sku = v.sku
      WHERE p.publication_status IN ('draft', 'published')
      ORDER BY p.crop, p.name
    `).all<Record<string, unknown>>().catch(() => ({ results: [] as Record<string, unknown>[] }));
    crops = (results || []).map((r) => ({
      productId: String(r.product_id),
      name: String(r.name),
      crop: typeof r.crop === "string" ? r.crop : null,
      slugPath: String(r.path).endsWith("/") ? String(r.path) : `${String(r.path)}/`,
      priceMinor: typeof r.price_minor === "number" ? r.price_minor : null,
      packUnit: typeof r.pack_unit === "string" ? r.pack_unit : null,
      packMilli: typeof r.pack_milli === "number" ? r.pack_milli : null,
      stockAvailable: typeof r.available_units === "number" ? r.available_units : null,
      stockKnown: Number(r.stock_known) === 1,
      plantSpacingMm: typeof r.plant_spacing_mm === "number" ? r.plant_spacing_mm : null,
      rowSpacingMm: typeof r.row_spacing_mm === "number" ? r.row_spacing_mm : null,
      seedsPerPack: typeof r.seeds_per_pack === "number" ? r.seeds_per_pack : null,
      sourceUrl: typeof r.source_url === "string" ? r.source_url : null,
      verifiedOn: typeof r.verified_on === "string" ? r.verified_on : null,
    }));
  }
  const result = hasInput ? calculatePlanner(input, crops) : null;
  return { input, result };
}

function err(errors: Record<string, string>, key: string) {
  return errors[key] ? <p className="field-error" role="alert">{errors[key]}</p> : null;
}

function formatArea(value: number) {
  return `${new Intl.NumberFormat("bg-BG", { maximumFractionDigits: 3 }).format(value)} m²`;
}

function plantLabel(count: number | null) {
  if (count == null) return "— растения";
  return count === 1 ? "1 растение" : `${count} растения`;
}

export default function GardenPlanner({ loaderData }: Route.ComponentProps) {
  const { input, result } = loaderData;
  const errors = result?.errors ?? {};
  const location = useLocation();
  const shopHref = goalCategory[input.goal] ? `/shop?category=${goalCategory[input.goal]}` : "/shop";

  return (
    <main className="container-shell planner-page">
      <PlannerScroll active={Boolean(result)} />
      <header className="planner-hero">
        <h1>Градински планировчик</h1>
        <p>Въведи площта и ще ти предложим какво да засадиш и колко пакета трябват.</p>
      </header>

      <Form method="get" action="/garden-planner" className="planner-form" key={location.search} preventScrollReset>
        <fieldset className="planner-card">
          <legend>Размер на градината</legend>
          <div className="planner-mode" role="radiogroup" aria-label="Начин на въвеждане">
            <label className="planner-chip"><input type="radio" name="mode" value="area" defaultChecked={input.mode === "area"} /> Площ в m²</label>
            <label className="planner-chip"><input type="radio" name="mode" value="dimensions" defaultChecked={input.mode === "dimensions"} /> Дължина × ширина</label>
          </div>
          <div className="planner-area-fields">
            <label>Площ (m²)<input name="areaM2" inputMode="decimal" defaultValue={input.areaM2} placeholder="напр. 6" /></label>
          </div>
          <div className="planner-dimension-fields">
            <label>Дължина (m)<input name="lengthM" inputMode="decimal" defaultValue={input.lengthM} placeholder="напр. 3" /></label>
            <label>Ширина (m)<input name="widthM" inputMode="decimal" defaultValue={input.widthM} placeholder="напр. 2" /></label>
          </div>
          {err(errors, "areaM2")}{err(errors, "lengthM")}{err(errors, "widthM")}
        </fieldset>

        <fieldset className="planner-card">
          <legend>Пътеки, бюджет и цел</legend>
          <div className="planner-grid">
            <label>Пътеки
              <select name="pathPercent" defaultValue={String(input.pathPercent ?? 15)}>
                {[0, 10, 15, 20, 25, 30, 40, 50, 60].map((v) => <option key={v} value={v}>{v}%</option>)}
              </select>
            </label>
            <label>Бюджет (€)
              <input name="budgetEur" inputMode="decimal" defaultValue={input.budgetEur} placeholder="по желание" />
            </label>
            <label>Цел
              <select name="goal" defaultValue={input.goal}>
                <option value="">Смесено</option>
                {plannerOptions.goals.map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          </div>
          {err(errors, "pathPercent")}{err(errors, "budgetEur")}{err(errors, "goal")}
        </fieldset>

        <details className="planner-card planner-more" open={Boolean(input.environment || input.season || input.light || input.experience)}>
          <summary>По желание: среда и сезон</summary>
          <div className="planner-grid">
            <label>Среда<select name="environment" defaultValue={input.environment}><option value="">Без значение</option>{plannerOptions.envs.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label>Сезон<select name="season" defaultValue={input.season}><option value="">Без значение</option>{plannerOptions.seasons.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label>Светлина<select name="light" defaultValue={input.light}><option value="">Без значение</option>{plannerOptions.lights.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
            <label>Опит<select name="experience" defaultValue={input.experience}><option value="">Без значение</option>{plannerOptions.experiences.map((v) => <option key={v} value={v}>{v}</option>)}</select></label>
          </div>
          {err(errors, "environment")}{err(errors, "season")}{err(errors, "light")}{err(errors, "experience")}
        </details>

        <button className="btn-primary planner-submit" type="submit">Изчисли</button>
      </Form>

      {result && (
        <section className="planner-result-panel" id="planner-result" aria-labelledby="planner-result-title">
          <h2 id="planner-result-title">Предложения</h2>
          {!result.ok ? (
            <p role="alert">Моля, коригирайте отбелязаните полета.</p>
          ) : (
            <div className="planner-result">
              <dl className="planner-stats">
                <div><dt>Площ</dt><dd>{formatArea(result.grossAreaM2 ?? 0)}</dd></div>
                <div><dt>Пътеки</dt><dd>{result.pathPercent}%</dd></div>
                <div className="planner-stat-main"><dt>За засаждане</dt><dd>{formatArea(result.plantingAreaM2 ?? 0)}</dd></div>
                {result.budgetMinor != null && <div><dt>Бюджет</dt><dd>{formatEur(result.budgetMinor)}</dd></div>}
                {result.totalKnownCostMinor != null && <div><dt>Семена</dt><dd>{formatEur(result.totalKnownCostMinor)}</dd></div>}
              </dl>
              {result.budgetExceeded && <p role="alert" className="field-error">Бюджетът е надвишен с {formatEur(Math.abs(result.budgetRemainingMinor ?? 0))}.</p>}
              {result.budgetRemainingMinor != null && !result.budgetExceeded && <p>Остатък: {formatEur(result.budgetRemainingMinor)}.</p>}
              {result.lines.length === 0 ? (
                <p className="muted">Няма предложения за тази площ.</p>
              ) : (
                <ul className="planner-lines">
                  {result.lines.map((line) => (
                    <li key={line.productId}>
                      <Link to={line.path}>{line.name}</Link>
                      <div className="planner-line-counts">
                        <strong>{plantLabel(line.plants)}</strong>
                        <strong>{line.packs != null ? `${line.packs} ${line.packs === 1 ? "пакет" : "пакета"}` : "пакет по грамаж"}</strong>
                      </div>
                      <span>{line.lineCostMinor != null ? formatEur(line.lineCostMinor) : line.priceMinor != null ? formatEur(line.priceMinor) : "цена неизвестна"}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted">Предложенията са ориентировъчни за тази площ.</p>
              <p><Link className="text-action" to={shopHref}>Към каталога</Link></p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
