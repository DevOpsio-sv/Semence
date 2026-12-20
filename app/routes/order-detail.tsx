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

export async function loader({ params, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const order = await getOrderByRef(env.DB, params.ref);
  if (!order) throw new Response(null, { status: 404 });
  const items = await getOrderItems(env.DB, String(order.id));
  return { order, items };
}

export default function OrderDetail({ loaderData }: Route.ComponentProps) {
  const { order, items } = loaderData;
  return (
    <main className="container-shell section-block commerce-page">
      <h1>Поръчка {String(order.public_ref)}</h1>
      <p>Статус на поръчката: {String(order.order_status)}</p>
      <p>Плащане: {String(order.payment_status)}</p>
      <p>Доставка: {String(order.shipment_status)}</p>
      {order.payment_method === "dev_test" && <p className="commerce-note">Това е DEV тестова поръчка. Не е извършена реална транзакция към myPOS.</p>}
      {order.delivery_quote_source === "dev_test" && <p className="commerce-note">Цената за доставка е тестова и не е тарифа от Speedy.</p>}
      <ul>{items.map((item) => <li key={String(item.sku)}>{String(item.product_name)} × {String(item.quantity)} — {formatEur(Number(item.line_total_minor))}</li>)}</ul>
      <p>Междинна сума: {formatEur(Number(order.subtotal_minor))}</p>
      <p>Доставка: {formatEur(Number(order.delivery_minor))}</p>
      <p>Данък: {formatEur(Number(order.tax_minor))}</p>
      <p><strong>Дължима сума: {formatEur(Number(order.total_minor))}</strong></p>
      <p><Link to="/shop">Към каталога</Link></p>
    </main>
  );
}
