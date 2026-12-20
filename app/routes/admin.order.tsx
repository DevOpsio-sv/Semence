import type { Route } from "./+types/admin.order";
import { redirect } from "react-router";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { consumeReservations, getOrderItems, releaseReservations } from "../modules/commerce/orders.server";
import { cancelOrderShipment, createOrderShipment, refreshShipmentTracking } from "../modules/delivery/shipments.server";

function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }

const orderLabels: Record<string, string> = {
  pending_confirmation: "Чака потвърждение", confirmed: "Потвърдена", processing: "В обработка",
  ready_for_shipment: "Готова за изпращане", shipped: "Изпратена", delivered: "Доставена",
  cancelled: "Анулирана", returned: "Върната",
};

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(params.id).first<Record<string, unknown>>();
  if (!order) throw new Response("Not found", { status: 404 });
  const items = await getOrderItems(db, params.id);
  const payments = await db.prepare("SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY created_at").bind(params.id).all<Record<string, unknown>>();
  const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(params.id).first<Record<string, unknown>>();
  const events = shipment
    ? await db.prepare("SELECT occurred_at, description, place FROM shipment_events WHERE shipment_id = ? ORDER BY id").bind(shipment.id).all<Record<string, unknown>>()
    : { results: [] as Record<string, unknown>[] };
  const error = new URL(request.url).searchParams.get("error");
  const body = `
    <p><a href="/admin/orders">← Поръчки и доставки</a></p>
    <h1>Поръчка ${esc(order.public_ref)}</h1>
    ${error ? `<p class="error">${esc(error)}</p>` : ""}
    <div class="grid">
      <div class="card"><h2>Клиент</h2>
        <p>${esc(order.customer_name)} · ${esc(order.customer_email)} · ${esc(order.customer_phone)}</p>
        <p>${esc(order.delivery_method)} ${esc(order.delivery_office_name || order.delivery_address || "")}</p>
        <p>${esc(order.delivery_site_name || "")} ${esc(order.delivery_street || "")} ${esc(order.delivery_street_no || "")}</p>
      </div>
      <div class="card"><h2>Суми</h2>
        <p>Междинна: ${(Number(order.subtotal_minor)/100).toFixed(2)} EUR</p>
        <p>Доставка: ${(Number(order.delivery_minor)/100).toFixed(2)} EUR</p>
        <p>Общо: ${(Number(order.total_minor)/100).toFixed(2)} EUR</p>
        <p>Поръчка ${esc(orderLabels[String(order.order_status)] || order.order_status)} · плащане ${esc(order.payment_status)} · пратка ${esc(order.shipment_status)}</p>
      </div>
    </div>
    <div class="card"><h2>Артикули</h2>
      <ul>${items.map((item)=>`<li>${esc(item.product_name)} · ${esc(item.sku)} × ${esc(item.quantity)}</li>`).join("")}</ul>
    </div>
    <div class="card"><h2>Плащания</h2>
      <ul>${(payments.results||[]).map((p)=>`<li>${esc(p.provider)} ${esc(p.status)} ${esc(p.provider_ref || p.merchant_ref)}</li>`).join("")}</ul>
    </div>
    <div class="card"><h2>Действия</h2>
      <form method="post"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <button class="btn" name="intent" value="confirm">Потвърди поръчката</button>
      </form>
      <form method="post" style="margin-top:12px"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <label>Статус<select name="order_status">${["confirmed","processing","ready_for_shipment","shipped","delivered","cancelled","returned"].map((s)=>`<option ${order.order_status===s?"selected":""} value="${s}">${esc(orderLabels[s] || s)}</option>`).join("")}</select></label>
        <button class="btn secondary" name="intent" value="status">Обнови статуса</button>
      </form>
      <form method="post" style="margin-top:12px"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <button class="btn secondary" name="intent" value="cancel">Анулирай и освободи резервацията</button>
      </form>
      <form method="post" style="margin-top:12px"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <button class="btn" name="intent" value="ship">Създай товарителница</button>
      </form>
      ${shipment?.provider_shipment_id ? `<p>Товарителница: ${esc(shipment.tracking_number || shipment.provider_shipment_id)} · ${esc(shipment.status)} · ${esc(shipment.operation_state || "")}</p>
        ${shipment.last_error ? `<p class="error">${esc(shipment.last_error)}</p>` : ""}
        <p><a class="btn" href="/admin/orders/${encodeURIComponent(params.id)}/label">Изтегли товарителница</a>
           <a class="btn secondary" href="/admin/orders/${encodeURIComponent(params.id)}/label?print=1" target="_blank">Отпечатай товарителница</a></p>
        <form method="post"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
          <button class="btn secondary" name="intent" value="track">Проследи пратката</button>
          <button class="btn secondary" name="intent" value="cancel-shipment">Отмени товарителницата</button>
        </form>
        <h3>История на пратката</h3>
        <ul>${(events.results||[]).map((event)=>`<li>${esc(event.occurred_at || "")} ${esc(event.description)} ${esc(event.place || "")}</li>`).join("") || "<li>Няма записани събития.</li>"}</ul>` : ""}
    </div>`;
  return { html: adminPage(`Поръчка ${order.public_ref}`, body, user, session.csrf_token, new URL(request.url).pathname) };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session, env } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const intent = String(form.get("intent") || "");
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(params.id).first<Record<string, unknown>>();
  if (!order) throw new Response("Not found", { status: 404 });
  try {
    if (intent === "confirm") {
      await db.prepare("UPDATE orders SET order_status = 'confirmed', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(params.id).run();
      await audit(db, { actor: user, action: "order.confirm", entityType: "order", entityId: params.id, summary: "Потвърдена поръчка" });
    }
    if (intent === "status") {
      const status = String(form.get("order_status") || "");
      await db.prepare("UPDATE orders SET order_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(status, params.id).run();
      if (status === "shipped") await consumeReservations(db, params.id, `admin:${user.email}`);
      await audit(db, { actor: user, action: "order.status", entityType: "order", entityId: params.id, summary: `Статус ${status}` });
    }
    if (intent === "cancel") {
      await releaseReservations(db, params.id, `admin:${user.email}`, "released");
      await db.prepare("UPDATE orders SET order_status = 'cancelled', payment_status = CASE WHEN payment_status = 'paid' THEN payment_status ELSE 'cancelled' END WHERE id = ?").bind(params.id).run();
      await audit(db, { actor: user, action: "order.cancel", entityType: "order", entityId: params.id, summary: "Анулирана поръчка" });
    }
    if (intent === "ship") {
      const created = await createOrderShipment(db, env, params.id, user.email);
      await audit(db, { actor: user, action: "shipment.create", entityType: "order", entityId: params.id, summary: `Товарителница ${String((created as { provider_shipment_id?: string } | null)?.provider_shipment_id || "")}` });
    }
    if (intent === "track") {
      await refreshShipmentTracking(db, env, params.id);
      await audit(db, { actor: user, action: "shipment.track", entityType: "order", entityId: params.id, summary: "Ръчно проследяване" });
    }
    if (intent === "cancel-shipment") {
      await cancelOrderShipment(db, env, params.id, "Анулирана от администратор");
      await audit(db, { actor: user, action: "shipment.cancel", entityType: "order", entityId: params.id, summary: "Отменена товарителница" });
    }
  } catch (error) {
    return redirect(`/admin/orders/${params.id}?error=${encodeURIComponent(error instanceof Error ? error.message : "Грешка")}`);
  }
  return redirect(`/admin/orders/${params.id}`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={loaderData.html} />; }
