import type { Route } from "./+types/admin.content.post-new";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { slugify } from "../modules/content/labels";

export function headers() { return htmlSecurityHeaders(); }
function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { user, session } = await adminContext(context, request);
  const body = `<p><a href="/admin/content">← Съдържание</a></p><h1>Нова статия</h1>
  <div class="card"><form method="post">
    <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
    <label>Заглавие<input name="title" required/></label>
    <label>Slug (празно = автоматично)<input name="slug"/></label>
    <label>Тема<input name="topic" value="градина"/></label>
    <label>Кратко описание<textarea name="excerpt" rows="3" required></textarea></label>
    <label>Съдържание<textarea name="body" rows="12" required></textarea></label>
    <label>Автор<input name="author_name" value="Семенце"/></label>
    <label>Статус<select name="status"><option value="draft">Чернова</option><option value="published">Публикувана</option><option value="archived">Архивирана</option></select></label>
    <label>Дата на публикуване (ISO, за published)<input name="published_at" placeholder="2026-12-19"/></label>
    <button class="btn" type="submit">Запази</button>
  </form></div>`;
  return { html: adminPage("Нова статия — Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}
export async function action({ request, context }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const title = String(form.get("title")||"").trim();
  const slug = slugify(String(form.get("slug")||"").trim() || title);
  const excerpt = String(form.get("excerpt")||"").trim();
  const body = String(form.get("body")||"").trim();
  const topic = String(form.get("topic")||"градина").trim() || "градина";
  const author = String(form.get("author_name")||"").trim() || null;
  const status = String(form.get("status")||"draft");
  const publishedAt = status === "published" ? (String(form.get("published_at")||"").trim() || new Date().toISOString().slice(0,10)) : null;
  if (!title || !slug || !excerpt || !body) throw new Response("Missing fields", {status:400});
  if (!['draft','published','archived'].includes(status)) throw new Response("Bad status", {status:400});
  const id = crypto.randomUUID();
  await db.prepare(`INSERT INTO journal_posts (id,slug,title,excerpt,body,topic,status,author_name,published_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .bind(id,slug,title,excerpt,body,topic,status,author,publishedAt).run();
  await audit(db, { actor:user, action:'content.create', entityType:'journal_post', entityId:id, summary:`Създадена статия ${title}`, after:{id,slug,title,status} });
  return redirect(`/admin/content/posts/${id}`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }
