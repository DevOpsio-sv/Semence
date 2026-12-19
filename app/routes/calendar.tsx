import { Form, Link } from "react-router";
import type { Route } from "./+types/calendar";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { listPublishedCalendarTasks } from "../modules/content/content.server";
import { actionLabel, type CalendarTask } from "../modules/content/calendar";

export function meta() {
  return [
    { title: "Градински календар за сеитба — Семенце" },
    { name: "description", content: "Календар за сеитба и засаждане по култури и месеци за България. Виж какво да правиш в градината този месец." },
  ];
}
export function headers(): HeadersInit { return htmlSecurityHeaders(); }

const MONTHS_FULL = ["Януари","Февруари","Март","Април","Май","Юни","Юли","Август","Септември","Октомври","Ноември","Декември"];
const MONTHS_SHORT = ["Яну","Фев","Мар","Апр","Май","Юни","Юли","Авг","Сеп","Окт","Ное","Дек"];
const ACTION_ORDER: CalendarTask["action"][] = ["seedlings", "sow_outdoor", "transplant", "care", "harvest"];
const ACTION_SHORT: Record<CalendarTask["action"], string> = { seedlings: "Р", sow_outdoor: "С", transplant: "З", care: "Г", harvest: "Б" };
const ACTION_CLASS: Record<CalendarTask["action"], string> = { seedlings: "cal-a-seedlings", sow_outdoor: "cal-a-sow", transplant: "cal-a-transplant", care: "cal-a-care", harvest: "cal-a-harvest" };

function sofiaMonth() {
  const m = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Sofia", month: "numeric" }).format(new Date()));
  return m >= 1 && m <= 12 ? m : 1;
}
function clampMonth(v: unknown, fallback: number) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : fallback;
}

type CropRow = { crop_name: string; crop_slug: string; category_slug: string | null; sort_order: number; byMonth: Map<number, CalendarTask[]>; notes: string[] };

function groupTasks(tasks: CalendarTask[]): CropRow[] {
  const map = new Map<string, CropRow>();
  for (const t of tasks) {
    let row = map.get(t.crop_slug);
    if (!row) {
      row = { crop_name: t.crop_name, crop_slug: t.crop_slug, category_slug: t.category_slug, sort_order: t.sort_order, byMonth: new Map(), notes: [] };
      map.set(t.crop_slug, row);
    }
    const list = row.byMonth.get(t.month) || [];
    list.push(t);
    row.byMonth.set(t.month, list);
    if (t.note && !row.notes.includes(t.note)) row.notes.push(t.note);
  }
  return Array.from(map.values()).sort((a, b) => a.sort_order - b.sort_order || a.crop_name.localeCompare(b.crop_name, "bg"));
}

function monthHref(month: number, crop: string, action: string, view: string) {
  const sp = new URLSearchParams();
  sp.set("month", String(month));
  if (crop) sp.set("crop", crop);
  if (action) sp.set("action", action);
  if (view === "year") sp.set("view", "year");
  return `/calendar?${sp.toString()}`;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env | undefined;
  const tasks = env?.DB ? await listPublishedCalendarTasks(env.DB).catch(() => []) : [];
  const url = new URL(request.url);
  const current = sofiaMonth();
  const month = clampMonth(url.searchParams.get("month"), current);
  const crop = (url.searchParams.get("crop") || "").trim();
  const action = (url.searchParams.get("action") || "").trim();
  const view = url.searchParams.get("view") === "year" ? "year" : "month";
  return { tasks, month, current, crop, action, view };
}

export default function Calendar({ loaderData }: Route.ComponentProps) {
  const { tasks, month, current, crop, action, view } = loaderData as {
    tasks: CalendarTask[]; month: number; current: number; crop: string; action: string; view: "month" | "year";
  };
  const allRows = groupTasks(tasks);
  const cropOptions = allRows.map((r) => ({ slug: r.crop_slug, name: r.crop_name }));
  const validCrop = cropOptions.some((c) => c.slug === crop) ? crop : "";
  const validAction = ACTION_ORDER.includes(action as CalendarTask["action"]) ? (action as CalendarTask["action"]) : "";

  const filtered = tasks.filter((t) => {
    if (validCrop && t.crop_slug !== validCrop) return false;
    if (validAction && t.action !== validAction) return false;
    return true;
  });
  const monthTasks = filtered.filter((t) => t.month === month);
  const monthRows = groupTasks(filtered);

  const actionGroups = ACTION_ORDER.map((a) => {
    const items = monthTasks.filter((t) => t.action === a);
    const byCrop = new Map<string, { crop_name: string; crop_slug: string; category_slug: string | null; notes: string[] }>();
    for (const t of items) {
      const existing = byCrop.get(t.crop_slug) || { crop_name: t.crop_name, crop_slug: t.crop_slug, category_slug: t.category_slug, notes: [] };
      if (t.note && !existing.notes.includes(t.note)) existing.notes.push(t.note);
      byCrop.set(t.crop_slug, existing);
    }
    return { action: a, items: Array.from(byCrop.values()) };
  }).filter((g) => g.items.length > 0);

  const prev = month === 1 ? 12 : month - 1;
  const next = month === 12 ? 1 : month + 1;
  const hasFilters = !!validCrop || !!validAction;

  return (
    <main>
      <div className="page-intro cal-intro">
        <div className="container-shell">
          <Link className="back-link" to="/journal">Градински дневник</Link>
          <h1>Градински календар</h1>
          <p>Избери месец и виж какво да сееш, засаждаш или прибираш.</p>
        </div>
      </div>

      <section className="container-shell section-block cal-tool" aria-labelledby="cal-month-title">
        <div className="cal-toolbar">
          <div className="cal-month-nav" aria-label="Избор на месец">
            <Link className="btn-secondary cal-nav-btn" to={monthHref(prev, validCrop, validAction, view)} preventScrollReset>← Предишен</Link>
            <div className="cal-month-current">
              <p className="eyebrow">Избран месец</p>
              <h2 id="cal-month-title">{MONTHS_FULL[month - 1]}</h2>
            </div>
            <Link className="btn-secondary cal-nav-btn" to={monthHref(next, validCrop, validAction, view)} preventScrollReset>Следващ →</Link>
          </div>
          <div className="cal-toolbar-actions">
            <Link className="text-action" to={monthHref(current, validCrop, validAction, view)} preventScrollReset>Този месец</Link>
            <Link className="text-action" to={monthHref(month, validCrop, validAction, view === "year" ? "month" : "year")} preventScrollReset>
              {view === "year" ? "Месечен изглед" : "Цялата година"}
            </Link>
          </div>
        </div>

        <Form method="get" className="cal-filters" preventScrollReset>
          <input type="hidden" name="month" value={String(month)} />
          {view === "year" ? <input type="hidden" name="view" value="year" /> : null}
          <label className="cal-filter">
            <span>Култура</span>
            <select name="crop" defaultValue={validCrop}>
              <option value="">Всички култури</option>
              {cropOptions.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </label>
          <label className="cal-filter">
            <span>Дейност</span>
            <select name="action" defaultValue={validAction}>
              <option value="">Всички дейности</option>
              {ACTION_ORDER.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
            </select>
          </label>
          <button className="btn-primary cal-filter-submit" type="submit">Покажи</button>
          {hasFilters ? <Link className="text-action" to={monthHref(month, "", "", view)} preventScrollReset>Изчисти филтрите</Link> : null}
        </Form>

        {view === "month" ? (
          <div className="cal-month-view">
            {actionGroups.length > 0 ? (
              <div className="cal-action-groups">
                {actionGroups.map((group) => (
                  <article key={group.action} className={`cal-action-group ${ACTION_CLASS[group.action]}`}>
                    <div className="cal-action-group-head">
                      <span className="cal-dot" aria-hidden="true">{ACTION_SHORT[group.action]}</span>
                      <h3>{actionLabel(group.action)}</h3>
                      <span className="cal-count">{group.items.length}</span>
                    </div>
                    <ul className="cal-crop-list">
                      {group.items.map((item) => (
                        <li key={item.crop_slug} className="cal-crop-item">
                          <div className="cal-crop-item-main">
                            <span className="cal-crop-name">{item.crop_name}</span>
                            {item.category_slug ? (
                              <Link className="text-action cal-crop-link" to={`/shop?category=${encodeURIComponent(item.category_slug)}`}>Виж семена</Link>
                            ) : null}
                          </div>
                          {item.notes.length > 0 ? (
                            <details className="cal-note-details">
                              <summary>Бележка</summary>
                              <ul>{item.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
                            </details>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state card-like cal-empty-state">
                <p className="status-pill">Няма задачи</p>
                <h3>Няма подходящи дейности за {MONTHS_FULL[month - 1].toLowerCase()}</h3>
                <p>{hasFilters ? "За избраните филтри няма резултат в този месец." : "За този месец няма публикувани дейности."}</p>
                <div className="action-row">
                  {hasFilters ? <Link className="btn-secondary" to={monthHref(month, "", "", view)} preventScrollReset>Изчисти филтрите</Link> : null}
                  <Link className="btn-primary" to={monthHref(next, validCrop, validAction, view)} preventScrollReset>Виж {MONTHS_FULL[next - 1].toLowerCase()}</Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="cal-year-view">
            <p className="muted cal-year-note">Годишен преглед. За подробности по култура използвай месечния изглед.</p>
            <div className="cal-table-wrap" tabIndex={0} aria-label="Годишна таблица с календар по култури и месеци">
              <table className="cal-table">
                <thead>
                  <tr>
                    <th className="cal-crop-col">Култура</th>
                    {MONTHS_SHORT.map((m, i) => <th key={m} scope="col" title={MONTHS_FULL[i]} aria-label={MONTHS_FULL[i]}>{m}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {monthRows.map((row) => (
                    <tr key={row.crop_slug}>
                      <th scope="row" className="cal-crop-col">
                        <span className="cal-crop-name">{row.crop_name}</span>
                      </th>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((mo) => {
                        const cell = row.byMonth.get(mo) || [];
                        const uniq = ACTION_ORDER.filter(a => cell.some(t => t.action === a));
                        const isSelected = mo === month;
                        return (
                          <td key={mo} className={`cal-cell ${uniq.length ? "cal-cell-active" : ""} ${isSelected ? "cal-cell-month" : ""}`}>
                            {uniq.length ? (
                              <div className="cal-cell-actions">
                                {uniq.map((a) => (
                                  <span key={a} className={`cal-dot ${ACTION_CLASS[a]}`} title={actionLabel(a)} aria-label={actionLabel(a)}>{ACTION_SHORT[a]}</span>
                                ))}
                              </div>
                            ) : <span className="cal-empty" aria-hidden="true">·</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <p className="cal-caveat-short">Сроковете са ориентировъчни за България. Тополюбивите култури се изнасят навън след риск от късни мразове.</p>
      </section>
    </main>
  );
}
