import type { Route } from "./+types/admin.orders";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage, escapeHtml as esc } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";

const ORDER_LABELS: Record<string, string> = {
  pending_confirmation: "Чака потвърждение", confirmed: "Потвърдена", processing: "В обработка",
  ready_for_shipment: "Готова за изпращане", shipped: "Изпратена", delivered: "Доставена",
  cancelled: "Анулирана", returned: "Върната",
};
const PAYMENT_LABELS: Record<string, string> = {
  pending: "Чака плащане", paid: "Платена", failed: "Неуспешно", cancelled: "Анулирано", refunded: "Възстановено",
};
const SHIPMENT_LABELS: Record<string, string> = {
  unshipped: "Неизпратена", created: "Създадена", in_transit: "В транзит", delivered: "Доставена", cancelled: "Анулирана", returned: "Върната",
};

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const status = url.searchParams.get("status") || "";
  const where = ["1=1"];
  const bind: string[] = [];
  if (q) { where.push("(public_ref LIKE ? OR customer_email LIKE ? OR customer_name LIKE ?)"); bind.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (status) { where.push("order_status = ?"); bind.push(status); }
  const { results } = await db.prepare(`SELECT id, public_ref, customer_name, customer_email, total_minor, order_status, payment_status, shipment_status, created_at FROM orders WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 200`)
    .bind(...bind).all<Record<string, unknown>>();
  const body = `
    <h1>Поръчки и доставки</h1>
    <div class="card">
      <form class="toolbar" method="get">
        <div><label>Търсене<input name="q" value="${esc(q)}"/></label></div>
        <div><label>Статус<select name="status"><option value="">Всички</option>
          ${["pending_confirmation","confirmed","processing","ready_for_shipment","shipped","delivered","cancelled","returned"].map((s)=>`<option value="${s}" ${status===s?"selected":""}>${ORDER_LABELS[s]}</option>`).join("")}
        </select></label></div>
        <div style="flex:0"><label>&nbsp;</label><button class="btn" type="submit">Филтър</button></div>
      </form>
    </div>
    <div class="card"><div class="table-wrap"><table><thead><tr><th>Реф.</th><th>Клиент</th><th>Сума</th><th>Поръчка</th><th>Плащане</th><th>Доставка</th><th></th></tr></thead><tbody>
      ${(results||[]).map((o)=>`<tr>
        <td>${esc(o.public_ref)}</td><td>${esc(o.customer_name)}<div class="muted">${esc(o.customer_email)}</div></td>
        <td>${(Number(o.total_minor)/100).toFixed(2)} €</td>
        <td>${esc(ORDER_LABELS[String(o.order_status)] || o.order_status)}</td><td>${esc(PAYMENT_LABELS[String(o.payment_status)] || o.payment_status)}</td><td>${esc(SHIPMENT_LABELS[String(o.shipment_status)] || o.shipment_status)}</td>
        <td><a class="btn secondary" href="/admin/orders/${encodeURIComponent(String(o.id))}">Отвори</a></td>
      </tr>`).join("") || '<tr><td colspan="7">Няма поръчки.</td></tr>'}
    </tbody></table></div></div>`;
  return { html: adminPage("Поръчки и доставки — Семенце админ", body, user, session.csrf_token, url.pathname) };
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={loaderData.html} />; }
