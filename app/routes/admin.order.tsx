import type { Route } from "./+types/admin.order";
import { redirect } from "react-router";
import { htmlSecurityHeaders } from "../lib/security";
import { adminContext, adminPage } from "../modules/admin/ui.server";
import { AdminHtml } from "../components/AdminHtml";
import { requireCsrf, audit } from "../modules/admin/auth.server";
import { consumeReservations, getOrderItems, releaseReservations } from "../modules/commerce/orders.server";
import { createShipment, printShipment, speedyConfig, trackShipment, SPEEDY_SERVICE_STANDARD } from "../modules/delivery/speedy.server";
import { testAdaptersEnabled } from "../modules/runtime/environment.server";

function esc(s: unknown){ return String(s ?? "").replace(/[&<>"']/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;" }[c]!)); }

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, session } = await adminContext(context, request);
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(params.id).first<Record<string, unknown>>();
  if (!order) throw new Response("Not found", { status: 404 });
  const items = await getOrderItems(db, params.id);
  const payments = await db.prepare("SELECT * FROM payment_transactions WHERE order_id = ? ORDER BY created_at").bind(params.id).all<Record<string, unknown>>();
  const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(params.id).first<Record<string, unknown>>();
  const body = `
    <p><a href="/admin/orders">← Поръчки</a></p>
    <h1>Поръчка ${esc(order.public_ref)}</h1>
    <div class="grid">
      <div class="card"><h2>Клиент</h2>
        <p>${esc(order.customer_name)} · ${esc(order.customer_email)} · ${esc(order.customer_phone)}</p>
        <p>${esc(order.delivery_method)} ${esc(order.delivery_office_name || order.delivery_address)}</p>
      </div>
      <div class="card"><h2>Суми</h2>
        <p>Междинна: ${(Number(order.subtotal_minor)/100).toFixed(2)} EUR</p>
        <p>Доставка: ${(Number(order.delivery_minor)/100).toFixed(2)} EUR (${esc(order.delivery_quote_source)})</p>
        <p>Общо: ${(Number(order.total_minor)/100).toFixed(2)} EUR</p>
        <p>Поръчка ${esc(order.order_status)} · плащане ${esc(order.payment_status)} · пратка ${esc(order.shipment_status)}</p>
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
        <label>Статус<select name="order_status">${["confirmed","processing","ready_for_shipment","shipped","delivered","cancelled","returned"].map((s)=>`<option ${order.order_status===s?"selected":""}>${s}</option>`).join("")}</select></label>
        <button class="btn" name="intent" value="status">Обнови статуса</button>
      </form>
      <form method="post" style="margin-top:12px"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <button class="btn secondary" name="intent" value="cancel">Анулирай и освободи резервацията</button>
      </form>
      <form method="post" style="margin-top:12px"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
        <button class="btn" name="intent" value="ship">Създай пратка Speedy</button>
      </form>
      ${shipment ? `<p>Пратка: ${esc(shipment.provider_shipment_id || shipment.id)} · ${esc(shipment.tracking_number || "")}</p>
        <form method="post"><input type="hidden" name="_csrf" value="${esc(session.csrf_token)}"/>
          <button class="btn secondary" name="intent" value="label">Етикет</button>
          <button class="btn secondary" name="intent" value="track">Проследи</button>
        </form>` : ""}
    </div>`;
  return { html: adminPage(`Поръчка ${order.public_ref}`, body, user, session.csrf_token) };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { db, user, session, env } = await adminContext(context, request);
  const form = await requireCsrf(request, session);
  const intent = String(form.get("intent") || "");
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(params.id).first<Record<string, unknown>>();
  if (!order) throw new Response("Not found", { status: 404 });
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
    const existing = await db.prepare("SELECT id FROM shipments WHERE order_id = ?").bind(params.id).first();
    if (existing) return redirect(`/admin/orders/${params.id}`);
    const speedy = speedyConfig(env);
    const test = testAdaptersEnabled(env, new URL(request.url));
    if (!speedy && !test) return redirect(`/admin/orders/${params.id}`);
    if (order.payment_method === "mypos_card" && order.payment_status !== "paid") return redirect(`/admin/orders/${params.id}`);
    let providerId = `DEV-TEST-${order.public_ref}`;
    if (speedy) {
      const created = await createShipment(speedy, {
        recipient: order.delivery_office_id
          ? { clientName: order.customer_name, privatePerson: true, phone1: { number: order.customer_phone }, email: order.customer_email, pickupOfficeId: Number(order.delivery_office_id) }
          : { clientName: order.customer_name, privatePerson: true, phone1: { number: order.customer_phone }, email: order.customer_email, address: { siteName: order.delivery_site_name, postCode: order.delivery_postcode, addressNote: order.delivery_address } },
        service: { serviceId: SPEEDY_SERVICE_STANDARD, autoAdjustPickupDate: true },
        content: { parcelsCount: 1, totalWeight: 0.5, contents: "SEEDS", package: "BOX" },
        payment: { courierServicePayer: "SENDER" },
        ref1: String(order.public_ref),
      });
      providerId = String(created.id || created.parcels?.[0]?.id || "");
      if (!providerId) throw new Error("Speedy did not return a shipment id.");
    }
    await db.prepare(`INSERT INTO shipments (id, order_id, provider, provider_shipment_id, tracking_number, status) VALUES (?, ?, ?, ?, ?, 'created')`)
      .bind(crypto.randomUUID(), params.id, speedy ? "speedy" : "dev_test", providerId, providerId).run();
    await db.prepare("UPDATE orders SET shipment_status = 'created', order_status = 'ready_for_shipment' WHERE id = ?").bind(params.id).run();
    await audit(db, { actor: user, action: "shipment.create", entityType: "order", entityId: params.id, summary: `Пратка ${providerId}` });
  }
  if (intent === "track") {
    const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(params.id).first<{ provider_shipment_id: string; provider: string }>();
    const speedy = speedyConfig(env);
    if (shipment && speedy && shipment.provider === "speedy") await trackShipment(speedy, shipment.provider_shipment_id);
    await db.prepare("UPDATE shipments SET last_sync_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE order_id = ?").bind(params.id).run();
  }
  if (intent === "label") {
    const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(params.id).first<{ provider_shipment_id: string; provider: string }>();
    const speedy = speedyConfig(env);
    if (shipment && speedy && shipment.provider === "speedy") {
      const printed = await printShipment(speedy, shipment.provider_shipment_id);
      const bytes = await printed.arrayBuffer();
      const key = `labels/${params.id}.pdf`;
      await env.MEDIA?.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });
      await db.prepare("UPDATE shipments SET label_r2_key = ? WHERE order_id = ?").bind(key, params.id).run();
    }
  }
  return redirect(`/admin/orders/${params.id}`);
}
export default function Page({ loaderData }: Route.ComponentProps){ return <AdminHtml html={loaderData.html} />; }
