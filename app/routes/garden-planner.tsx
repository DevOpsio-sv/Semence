import { Form, Link } from "react-router";
import type { Route } from "./+types/garden-planner";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { calculatePlanner, plannerOptions, type PlannerInput, type VerifiedCrop } from "../modules/garden-planner/planner";

export function meta() {
  return [
    { title: "Градински планировчик — Семенце" },
    { name: "description", content: "Ориентировъчен калкулатор за площ, пътеки, бюджет и проверени данни за засяване. Без измислени агрономически обещания." },
  ];
}
export function headers(): HeadersInit { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const sp = url.searchParams;
  const hasInput = sp.has('mode') || sp.has('areaM2') || sp.has('lengthM') || sp.has('widthM') || sp.has('budgetEur');
  const input: PlannerInput = {
    mode: sp.get('mode') === 'dimensions' ? 'dimensions' : 'area',
    areaM2: sp.get('areaM2') ?? '',
    lengthM: sp.get('lengthM') ?? '',
    widthM: sp.get('widthM') ?? '',
    pathPercent: Number(sp.get('pathPercent') ?? '15'),
    budgetEur: sp.get('budgetEur') ?? '',
    environment: sp.get('environment') ?? '',
    season: sp.get('season') ?? '',
    light: sp.get('light') ?? '',
    goal: sp.get('goal') ?? '',
    experience: sp.get('experience') ?? '',
  };
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env | undefined;
  let crops: VerifiedCrop[] = [];
  if (env?.DB) {
    // Verified cultivation profiles only. cultivation_candidate is intentionally ignored.
    const { results } = await env.DB.prepare(`
      SELECT cp.sku, cp.plant_spacing_mm, cp.row_spacing_mm, cp.seeds_per_pack, cp.source_url, cp.verified_on,
             p.id as product_id, p.name, p.slug,
             r.price_minor, r.pack_unit, r.pack_milli,
             b.available_units, CASE WHEN b.sku IS NULL THEN 0 ELSE 1 END as stock_known
      FROM catalogue_cultivation_profiles cp
      JOIN catalogue_variants v ON v.sku = cp.sku
      JOIN catalogue_products p ON p.id = v.product_id
      LEFT JOIN catalogue_public_review r ON r.product_id = p.id
      LEFT JOIN inventory_balances b ON b.sku = v.sku
      WHERE p.publication_status = 'draft'
      ORDER BY p.name
    `).all<Record<string, unknown>>().catch(() => ({ results: [] as Record<string,unknown>[] }));
    crops = (results || []).map((r) => ({
      productId: String(r.product_id), name: String(r.name), slugPath: `/produkt/${String(r.slug)}`,
      priceMinor: typeof r.price_minor === 'number' ? r.price_minor : null,
      packUnit: typeof r.pack_unit === 'string' ? r.pack_unit : null,
      packMilli: typeof r.pack_milli === 'number' ? r.pack_milli : null,
      stockAvailable: typeof r.available_units === 'number' ? r.available_units : null,
      stockKnown: Number(r.stock_known) === 1,
      plantSpacingMm: typeof r.plant_spacing_mm === 'number' ? r.plant_spacing_mm : null,
      rowSpacingMm: typeof r.row_spacing_mm === 'number' ? r.row_spacing_mm : null,
      seedsPerPack: typeof r.seeds_per_pack === 'number' ? r.seeds_per_pack : null,
      sourceUrl: typeof r.source_url === 'string' ? r.source_url : null,
      verifiedOn: typeof r.verified_on === 'string' ? r.verified_on : null,
    }));
  }
  const result = hasInput ? calculatePlanner(input, crops) : null;
  return { input, result, verifiedCount: crops.length };
}

function err(errors: Record<string,string>, key: string) {
  return errors[key] ? <p className="field-error" role="alert">{errors[key]}</p> : null;
}

export default function GardenPlanner({ loaderData }: Route.ComponentProps) {
  const { input, result, verifiedCount } = loaderData;
  const errors = result?.errors ?? {};
  return (
    <main className="container-shell planner-page section-block">
      <Link className="back-link" to="/">Начало</Link>
      <div className="garden-feature planner-detail">
        <img className="feature-photo" src="/semence-media/garden-beds.webp" alt="" width={508} height={508} />
        <div className="feature-copy">
          <p className="eyebrow">Ориентировъчен план</p>
          <h1>Градински планировчик</h1>
          <p>Въведи площта, условията и бюджета. Калкулаторът дава ориентировъчна оценка за площ за засаждане и показва само проверени данни за култури. Непроверени данни не се използват.</p>
        </div>
      </div>

      <section className="section-block" aria-labelledby="planner-form-title">
        <h2 id="planner-form-title">Въведи данни</h2>
        <Form method="get" className="planner-form" preventScrollReset>
          <fieldset>
            <legend>Площ</legend>
            <label><input type="radio" name="mode" value="area" defaultChecked={input.mode==='area'} /> Площ в m²</label>
            <label><input type="radio" name="mode" value="dimensions" defaultChecked={input.mode==='dimensions'} /> Дължина × ширина (m)</label>
            <div className="planner-grid">
              <label>Площ (m²)<input name="areaM2" inputMode="decimal" defaultValue={input.areaM2} placeholder="напр. 6" /></label>
              <label>Дължина (m)<input name="lengthM" inputMode="decimal" defaultValue={input.lengthM} placeholder="напр. 3" /></label>
              <label>Ширина (m)<input name="widthM" inputMode="decimal" defaultValue={input.widthM} placeholder="напр. 2" /></label>
            </div>
            {err(errors,'areaM2')}{err(errors,'lengthM')}{err(errors,'widthM')}
          </fieldset>
          <div className="planner-grid">
            <label>Пътеки/достъп (% от брутната площ)
              <select name="pathPercent" defaultValue={String(input.pathPercent ?? 15)}>
                {[0,10,15,20,25,30,40,50,60].map(v => <option key={v} value={v}>{v}%</option>)}
              </select>
            </label>
            <label>Среда<select name="environment" defaultValue={input.environment}><option value="">Избери</option>{plannerOptions.envs.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
            <label>Сезон<select name="season" defaultValue={input.season}><option value="">Избери</option>{plannerOptions.seasons.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
            <label>Светлина<select name="light" defaultValue={input.light}><option value="">Избери</option>{plannerOptions.lights.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
            <label>Цел<select name="goal" defaultValue={input.goal}><option value="">Избери</option>{plannerOptions.goals.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
            <label>Опит<select name="experience" defaultValue={input.experience}><option value="">Избери</option>{plannerOptions.experiences.map(v=><option key={v} value={v}>{v}</option>)}</select></label>
            <label>Бюджет (EUR)<input name="budgetEur" inputMode="decimal" defaultValue={input.budgetEur} placeholder="напр. 20" /></label>
          </div>
          {err(errors,'pathPercent')}{err(errors,'environment')}{err(errors,'season')}{err(errors,'light')}{err(errors,'goal')}{err(errors,'experience')}{err(errors,'budgetEur')}
          <p className="muted">Изчислението е детерминистично: същите входни данни и същите проверени данни дават същия резултат.</p>
          <button className="btn-primary" type="submit">Изчисли</button>
        </Form>
      </section>

      {result && (
        <section className="section-block" aria-labelledby="planner-result-title">
          <h2 id="planner-result-title">Резултат</h2>
          {!result.ok ? (
            <div className="card"><p role="alert">Моля, коригирай отбелязаните полета.</p></div>
          ) : (
            <div className="card">
              <dl className="planner-stats">
                <div><dt>Брутна площ</dt><dd>{result.grossAreaM2} m²</dd></div>
                <div><dt>Пътеки/достъп</dt><dd>{result.pathPercent}%</dd></div>
                <div><dt>Площ за засаждане</dt><dd>{result.plantingAreaM2} m²</dd></div>
                <div><dt>Проверени култури с данни</dt><dd>{verifiedCount}</dd></div>
                <div><dt>Бюджет</dt><dd>{result.budgetMinor != null ? `${(result.budgetMinor/100).toFixed(2)} EUR` : 'Не е зададен'}</dd></div>
                <div><dt>Позната цена</dt><dd>{result.totalKnownCostMinor != null ? `${(result.totalKnownCostMinor/100).toFixed(2)} EUR` : 'Не може да се изчисли'}</dd></div>
              </dl>
              {result.budgetExceeded && <p role="alert" className="field-error">Бюджетът е надвишен с {(Math.abs(result.budgetRemainingMinor ?? 0)/100).toFixed(2)} EUR. Оценката е показана честно и не е скрита.</p>}
              {result.budgetRemainingMinor != null && !result.budgetExceeded && <p>Остатък от бюджета: {(result.budgetRemainingMinor/100).toFixed(2)} EUR.</p>}
              {result.insufficientVerifiedData && (
                <div className="empty-state">
                  <p className="status-pill">Недостатъчни проверени данни</p>
                  <h3>Няма проверени данни за разстояния и семена</h3>
                  <p>За този каталог все още няма записи в <code>catalogue_cultivation_profiles</code> с проверен източник и дата. Непроверените <code>cultivation_candidate</code> данни не се използват за изчисления. Площта и бюджетната структура са изчислени, но брой растения/пакети не се гадаят.</p>
                </div>
              )}
              {result.lines.length > 0 && (
                <table className="planner-table"><thead><tr><th>Продукт</th><th>Растения</th><th>Пакети</th><th>Цена</th><th>Наличност</th><th>Бележки</th></tr></thead>
                <tbody>{result.lines.map(line => (
                  <tr key={line.productId}>
                    <td><Link to={line.path}>{line.name}</Link><div className="muted">{line.provenance}</div></td>
                    <td>{line.plants ?? 'неизвестно'}</td>
                    <td>{line.packs ?? 'неизвестно'}</td>
                    <td>{line.lineCostMinor != null ? `${(line.lineCostMinor/100).toFixed(2)} EUR` : (line.priceMinor != null ? `${(line.priceMinor/100).toFixed(2)} EUR/пакет` : 'неизвестна')}</td>
                    <td>{line.stockKnown ? `${line.stockAvailable} налични` : 'неизвестна'}</td>
                    <td>{line.unknowns.join(' ') || '—'}</td>
                  </tr>
                ))}</tbody></table>
              )}
              <ul className="muted">{result.notes.map((n,i)=><li key={i}>{n}</li>)}</ul>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
