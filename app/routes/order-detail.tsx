import { Link } from "react-router";
import type { Route } from "./+types/order-detail";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { getOrderByRef, getOrderItems } from "../modules/commerce/orders.server";
import { formatEur } from "../modules/commerce/money";

export function headers() { return htmlSecurityHeaders(); }
export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: loaderData ? `Поръчка ${loaderData.order.public_ref} — Семенце` : "Поръчка — Семенце" }];
}

function readOrderCookie(request: Request) {
  const raw = request.headers.get("Cookie") ?? "";
  const match = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith("semence_order="));
  return match ? decodeURIComponent(match.slice("semence_order=".length)) : "";
}

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const order = await getOrderByRef(env.DB, params.ref);
  if (!order) throw new Response(null, { status: 404 });
  const token = String(order.access_token || "");
  if (token) {
    const cookie = readOrderCookie(request);
    const queryToken = new URL(request.url).searchParams.get("t") || "";
    if (cookie !== `${params.ref}.${token}` && queryToken !== token) throw new Response(null, { status: 404 });
  }
  const items = await getOrderItems(env.DB, String(order.id));
  const shipment = await env.DB.prepare("SELECT tracking_number, status FROM shipments WHERE order_id = ?").bind(order.id)
    .first<{ tracking_number: string | null; status: string }>();
  return { order, items, shipment };
}

const deliveryLabels: Record<string, string> = {
  speedy_office: "До офис на Speedy",
  speedy_locker: "До автомат на Speedy",
  speedy_address: "До адрес",
};

const orderStatusLabels: Record<string, string> = {
  pending: "Очаква потвърждение",
  confirmed: "Потвърдена",
  cancelled: "Отказана",
};

const paymentStatusLabels: Record<string, string> = {
  pending: "Очаква плащане",
  paid: "Платена",
  cancelled: "Отказано плащане",
};

export default function OrderDetail({ loaderData }: Route.ComponentProps) {
  const { order, items, shipment } = loaderData;
  const tracking = shipment?.tracking_number;
  return (
    <main className="container-shell section-block commerce-page">
      <h1>Поръчка {String(order.public_ref)}</h1>
      <p>Статус на поръчката: {orderStatusLabels[String(order.order_status)] ?? "В обработка"}</p>
      <p>Плащане: {paymentStatusLabels[String(order.payment_status)] ?? "В обработка"}</p>
      <p>Доставка: {deliveryLabels[String(order.delivery_method)] ?? String(order.delivery_method)}</p>
      <p>Дестинация: {String(order.delivery_office_name || [order.delivery_site_name, order.delivery_street, order.delivery_street_no, order.delivery_address].filter(Boolean).join(", "))}</p>
      {tracking && (
        <p>
          Товарителница: {tracking}.{" "}
          <a href={`https://www.speedy.bg/bg/track-shipment?shipmentNumber=${encodeURIComponent(tracking)}`} rel="noreferrer">Проследи пратката</a>
        </p>
      )}
      <ul>{items.map((item) => <li key={String(item.sku)}>{String(item.product_name)} × {String(item.quantity)} — {formatEur(Number(item.line_total_minor))}</li>)}</ul>
      <p>Междинна сума: {formatEur(Number(order.subtotal_minor))}</p>
      <p>Доставка: {formatEur(Number(order.delivery_minor))}</p>
      <p><strong>Дължима сума: {formatEur(Number(order.total_minor))}</strong></p>
      <p><Link to="/shop">Към каталога</Link></p>
    </main>
  );
}
