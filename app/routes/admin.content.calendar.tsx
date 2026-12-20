import type { Route } from "./+types/admin.content.calendar";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { slugify } from "../modules/content/labels";
import { CALENDAR_ACTIONS, actionLabel } from "../modules/content/calendar";

export function headers() { return htmlSecurityHeaders(); }
function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }
const MONTHS = ["Януари","Февруари","Март","Април","Май","Юни","Юли","Август","Септември","Октомври","Ноември","Декември"];
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const row = await db.prepare(`SELECT * FROM calendar_tasks WHERE id=?`).bind(params.id).first<Record<string,unknown>>();
  if (!row) throw new Response("Not found", {status:404});
  const saved = new URL(request.url).searchParams.get('saved');
  const error = new URL(request.url).searchParams.get('error');
  const body = `<p><a href="/admin/content">← Съдържание</a></p><h1>Редакция на календарен ред</h1>${saved?'<p style="color:#2f6b2f">Запазено.</p>':''}${error?`<p class="error">${esc(error)}</p>`:''}
  <div class="card"><form method="post">
    <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
    <label>Култура<input name="crop_name" required value="${esc(row.crop_name)}"/></label>
    <label>Slug на култура<input name="crop_slug" required value="${esc(row.crop_slug)}"/></label>
    <label>Категория (slug, по избор)<input name="category_slug" value="${esc(row.category_slug)}"/></label>
    <label>Месец<select name="month" required>${MONTHS.map((m,i)=>`<option value="${i+1}" ${Number(row.month)===i+1?'selected':''}>${i+1} — ${m}</option>`).join('')}</select></label>
    <label>Действие<select name="action" required>${CALENDAR_ACTIONS.map(a=>`<option value="${a}" ${row.action===a?'selected':''}>${actionLabel(a)}</option>`).join('')}</select></label>
    <label>Бележка (по избор)<input name="note" value="${esc(row.note)}"/></label>
    <label>Ред (sort_order)<input name="sort_order" type="number" value="${esc(row.sort_order)}"/></label>
    <label>Статус<select name="status">${[['draft','Чернова'],['published','Публикуван'],['archived','Архивиран']].map(([value,label])=>`<option value="${value}" ${row.status===value?'selected':''}>${label}</option>`).join('')}</select></label>
    <button class="btn" type="submit">Запази</button>
  </form></div>`;
  return { html: adminPage("Редакция календар - Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}
export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const id = String(params.id);
  const before = await db.prepare(`SELECT * FROM calendar_tasks WHERE id=?`).bind(id).first<Record<string,unknown>>();
  if (!before) throw new Response("Not found", {status:404});
  const cropName = String(form.get("crop_name")||"").trim();
  const cropSlug = slugify(String(form.get("crop_slug")||"").trim() || cropName);
  const categorySlug = String(form.get("category_slug")||"").trim() || null;
  const month = Number(form.get("month"));
  const action = String(form.get("action")||"");
  const note = String(form.get("note")||"").trim() || null;
  const sortOrder = Number(form.get("sort_order")||100);
  const status = String(form.get("status")||"draft");
  if (!cropName || !cropSlug || !month || month<1 || month>12) throw new Response("Missing/invalid fields", {status:400});
  if (!CALENDAR_ACTIONS.includes(action as typeof CALENDAR_ACTIONS[number])) throw new Response("Bad action", {status:400});
  if (!['draft','published','archived'].includes(status)) throw new Response("Bad status", {status:400});
  await db.prepare(`UPDATE calendar_tasks SET crop_name=?,crop_slug=?,category_slug=?,month=?,action=?,note=?,status=?,sort_order=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`)
    .bind(cropName,cropSlug,categorySlug,month,action,note,status,Number.isFinite(sortOrder)?sortOrder:100,id).run();
  const after = await db.prepare(`SELECT calendar_tasks.* FROM calendar_tasks WHERE id=?`).bind(id).first<Record<string,unknown>>();
  await audit(db, { actor:user, action:'content.update', entityType:'calendar_task', entityId:id, summary:`Редактиран календарен ред ${cropName}`, before, after });
  return redirect(`/admin/content/calendar/${id}?saved=1`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }
