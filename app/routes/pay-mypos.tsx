import type { Route } from "./+types/pay-mypos";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { getOrderByRef, getOrderItems } from "../modules/commerce/orders.server";
import { buildPurchaseFields, myposCheckoutUrl, myposConfig, splitCustomerName } from "../modules/payments/mypos.server";

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const config = myposConfig(env);
  const order = await getOrderByRef(env.DB, params.ref);
  if (!order || order.payment_method !== "mypos_card") throw new Response(null, { status: 404 });
  if (!config) {
    return { unavailable: true as const, fields: null, action: null };
  }
  const items = await getOrderItems(env.DB, String(order.id));
  const origin = new URL(request.url).origin;
  const names = splitCustomerName(String(order.customer_name));
  const fields = await buildPurchaseFields(config, {
    orderId: String(order.public_ref),
    amountMinor: Number(order.total_minor),
    okUrl: `${origin}/pay/mypos/return?ref=${order.public_ref}`,
    cancelUrl: `${origin}/pay/mypos/cancel?ref=${order.public_ref}`,
    notifyUrl: `${origin}/pay/mypos/notify`,
    email: String(order.customer_email),
    firstName: names.firstName,
    lastName: names.lastName,
    phone: String(order.customer_phone),
    items: items.map((item) => ({ name: String(item.product_name), quantity: Number(item.quantity), unitMinor: Number(item.unit_price_minor) })),
    deliveryMinor: Number(order.delivery_minor),
  });
  return { unavailable: false as const, fields, action: myposCheckoutUrl(config.sandbox) };
}

export default function PayMypos({ loaderData }: Route.ComponentProps) {
  if (loaderData.unavailable || !loaderData.fields || !loaderData.action) {
    return (
      <main className="container-shell section-block">
        <h1>Плащането с карта не е конфигурирано</h1>
        <p>Поръчката е записана, но myPOS credentials липсват. Няма да бъде маркирана като платена.</p>
      </main>
    );
  }
  return (
    <main className="container-shell section-block">
      <h1>Пренасочване към myPOS</h1>
      <p>Ще въведеш данните за картата в защитената страница на myPOS.</p>
      <form method="post" action={loaderData.action}>
        {Object.entries(loaderData.fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <button className="btn-primary" type="submit">Продължи към myPOS</button>
      </form>
      <script dangerouslySetInnerHTML={{ __html: "document.forms[0]?.submit()" }} />
    </main>
  );
}
