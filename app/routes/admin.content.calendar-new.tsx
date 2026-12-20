import type { Route } from "./+types/admin.content.calendar-new";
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
export async function loader({ request, context }: Route.LoaderArgs) {
  const { user, session } = await adminContext(context, request);
  const body = `<p><a href="/admin/content">← Съдържание</a></p><h1>Нов календарен ред</h1>
  <div class="card"><form method="post">
    <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
    <label>Култура<input name="crop_name" required placeholder="напр. Домати"/></label>
    <label>Slug на култура<input name="crop_slug" placeholder="domati"/></label>
    <label>Категория (slug, по избор)<input name="category_slug" placeholder="domati"/></label>
    <label>Месец<select name="month" required>${MONTHS.map((m,i)=>`<option value="${i+1}">${i+1} — ${m}</option>`).join('')}</select></label>
    <label>Действие<select name="action" required>${CALENDAR_ACTIONS.map(a=>`<option value="${a}">${actionLabel(a)}</option>`).join('')}</select></label>
    <label>Бележка (по избор)<input name="note"/></label>
    <label>Ред (sort_order)<input name="sort_order" type="number" value="100"/></label>
    <label>Статус<select name="status"><option value="draft">Чернова</option><option value="published">Публикуван</option><option value="archived">Архивиран</option></select></label>
    <button class="btn" type="submit">Запази</button>
  </form></div>`;
  return { html: adminPage("Нов календарен ред - Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}
export async function action({ request, context }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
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
  const id = `cal-${crypto.randomUUID()}`;
  await db.prepare(`INSERT INTO calendar_tasks (id,crop_name,crop_slug,category_slug,month,action,note,status,sort_order) VALUES (?,?,?,?,?,?,?,?,?)`)
    .bind(id,cropName,cropSlug,categorySlug,month,action,note,status,Number.isFinite(sortOrder)?sortOrder:100).run();
  await audit(db, { actor:user, action:'content.create', entityType:'calendar_task', entityId:id, summary:`Създаден календарен ред ${cropName}`, after:{id,cropName,cropSlug,month,action,status} });
  return redirect(`/admin/content/calendar/${id}`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }
