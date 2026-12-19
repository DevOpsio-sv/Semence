import type { Route } from "./+types/admin.content";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { actionLabel } from "../modules/content/calendar";

export function headers() { return htmlSecurityHeaders(); }
function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }
const MONTHS = ["","Януари","Февруари","Март","Април","Май","Юни","Юли","Август","Септември","Октомври","Ноември","Декември"];
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const posts = await db.prepare(`SELECT id,slug,title,status,published_at,updated_at FROM journal_posts ORDER BY updated_at DESC LIMIT 100`).all<Record<string,unknown>>();
  const cal = await db.prepare(`SELECT id,crop_name,month,action,status,sort_order,updated_at FROM calendar_tasks ORDER BY sort_order ASC, crop_name ASC, month ASC LIMIT 500`).all<Record<string,unknown>>();
  const body = `
    <h1>Съдържание</h1>
    <p class="muted">Журнални статии и градински календар. Публично се вижда само публикувано съдържание.</p>
    <div class="card"><h2>Статии</h2>
      <p><a class="btn" href="/admin/content/posts/new">Нова статия</a></p>
      <table><thead><tr><th>Заглавие</th><th>Статус</th><th>Публикувана</th><th></th></tr></thead><tbody>
        ${(posts.results||[]).map((p)=>`<tr><td>${esc(p.title)}<div class="muted">/journal/${esc(p.slug)}</div></td><td>${esc(p.status)}</td><td>${esc(p.published_at||'')}</td><td><a class="btn secondary" href="/admin/content/posts/${encodeURIComponent(String(p.id))}">Редакция</a></td></tr>`).join('') || '<tr><td colspan="4" class="muted">Няма статии.</td></tr>'}
      </tbody></table>
    </div>
    <div class="card"><h2>Календар (култура / месец / действие)</h2>
      <p><a class="btn" href="/admin/content/calendar/new">Нов календарен ред</a></p>
      <table><thead><tr><th>Култура</th><th>Месец</th><th>Действие</th><th>Статус</th><th></th></tr></thead><tbody>
        ${(cal.results||[]).map((c)=>`<tr><td>${esc(c.crop_name)}</td><td>${esc(MONTHS[Number(c.month)]||c.month)}</td><td>${esc(actionLabel(String(c.action) as 'seedlings'|'sow_outdoor'|'transplant'|'care'|'harvest'))}</td><td>${esc(c.status)}</td><td><a class="btn secondary" href="/admin/content/calendar/${encodeURIComponent(String(c.id))}">Редакция</a></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Няма календарни редове.</td></tr>'}
      </tbody></table>
    </div>`;
  return { html: adminPage("Съдържание - Семенце админ", body, user, session.csrf_token) };
}
export default function AdminContent({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }
