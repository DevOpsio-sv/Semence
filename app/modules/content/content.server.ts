export type JournalPost = { id:string; slug:string; title:string; excerpt:string; body:string; topic:string; status:string; author_name:string|null; published_at:string|null; updated_at:string };

import type { CalendarTask } from './calendar';
export type { CalendarTask };
export { CALENDAR_ACTIONS, actionLabel } from './calendar';

export async function listPublishedPosts(db: D1Database) {
  const { results } = await db.prepare(`SELECT id,slug,title,excerpt,body,topic,status,author_name,published_at,updated_at FROM journal_posts WHERE status='published' ORDER BY published_at DESC, updated_at DESC`).all<JournalPost>();
  return results || [];
}
export async function getPublishedPost(db: D1Database, slug: string) {
  return await db.prepare(`SELECT id,slug,title,excerpt,body,topic,status,author_name,published_at,updated_at FROM journal_posts WHERE slug=? AND status='published'`).bind(slug).first<JournalPost>();
}
export async function listPublishedCalendarTasks(db: D1Database) {
  const { results } = await db.prepare(`SELECT id,crop_name,crop_slug,category_slug,month,action,note,status,sort_order,updated_at FROM calendar_tasks WHERE status='published' ORDER BY sort_order ASC, crop_name ASC, month ASC, action ASC`).all<CalendarTask>();
  return results || [];
}
export async function listAllCalendarTasks(db: D1Database) {
  const { results } = await db.prepare(`SELECT id,crop_name,crop_slug,category_slug,month,action,note,status,sort_order,updated_at FROM calendar_tasks ORDER BY sort_order ASC, crop_name ASC, month ASC, action ASC`).all<CalendarTask>();
  return results || [];
}
