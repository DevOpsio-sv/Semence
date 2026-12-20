import type { Route } from "./+types/admin.content.post";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { redirect } from "react-router";
import { slugify } from "../modules/content/labels";

export function headers() { return htmlSecurityHeaders(); }
function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const post = await db.prepare(`SELECT * FROM journal_posts WHERE id=?`).bind(params.id).first<Record<string,unknown>>();
  if (!post) throw new Response("Not found", {status:404});
  const saved = new URL(request.url).searchParams.get('saved');
  const body = `<p><a href="/admin/content">← Съдържание</a></p><h1>Редакция на статия</h1>${saved?'<p style="color:#2f6b2f">Запазено.</p>':''}
  <div class="card"><form method="post">
    <input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
    <label>Заглавие<input name="title" required value="${esc(post.title)}"/></label>
    <label>Slug<input name="slug" required value="${esc(post.slug)}"/></label>
    <label>Тема<input name="topic" value="${esc(post.topic)}"/></label>
    <label>Кратко описание<textarea name="excerpt" rows="3" required>${esc(post.excerpt)}</textarea></label>
    <label>Съдържание<textarea name="body" rows="12" required>${esc(post.body)}</textarea></label>
    <label>Автор<input name="author_name" value="${esc(post.author_name)}"/></label>
    <label>Статус<select name="status">${[['draft','Чернова'],['published','Публикувана'],['archived','Архивирана']].map(([value,label])=>`<option value="${value}" ${post.status===value?'selected':''}>${label}</option>`).join('')}</select></label>
    <label>Дата на публикуване<input name="published_at" value="${esc(post.published_at||'')}"/></label>
    <button class="btn" type="submit">Запази</button>
  </form></div>
  <p class="muted">Публичен адрес (само при published): /journal/${esc(post.slug)}</p>`;
  return { html: adminPage("Редакция статия — Семенце админ", body, user, session.csrf_token, new URL(request.url).pathname) };
}
export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const id = String(params.id);
  const before = await db.prepare(`SELECT * FROM journal_posts WHERE id=?`).bind(id).first<Record<string,unknown>>();
  if (!before) throw new Response("Not found", {status:404});
  const title = String(form.get("title")||"").trim();
  const slug = slugify(String(form.get("slug")||"").trim() || title);
  const excerpt = String(form.get("excerpt")||"").trim();
  const body = String(form.get("body")||"").trim();
  const topic = String(form.get("topic")||"градина").trim() || "градина";
  const author = String(form.get("author_name")||"").trim() || null;
  const status = String(form.get("status")||"draft");
  const publishedAt = status === "published" ? (String(form.get("published_at")||"").trim() || String(before.published_at||'') || new Date().toISOString().slice(0,10)) : null;
  if (!title || !slug || !excerpt || !body) throw new Response("Missing fields", {status:400});
  if (!['draft','published','archived'].includes(status)) throw new Response("Bad status", {status:400});
  await db.prepare(`UPDATE journal_posts SET slug=?,title=?,excerpt=?,body=?,topic=?,status=?,author_name=?,published_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`)
    .bind(slug,title,excerpt,body,topic,status,author,publishedAt,id).run();
  const after = await db.prepare(`SELECT * FROM journal_posts WHERE id=?`).bind(id).first<Record<string,unknown>>();
  await audit(db, { actor:user, action:'content.update', entityType:'journal_post', entityId:id, summary:`Обновена статия ${title}`, before, after });
  return redirect(`/admin/content/posts/${id}?saved=1`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={(loaderData as {html:string}).html} />; }
