import { Link } from "react-router";
import type { Route } from "./+types/pay-mypos-return";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { getOrderByRef } from "../modules/commerce/orders.server";

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const ref = new URL(request.url).searchParams.get("ref") || "";
  const order = ref ? await getOrderByRef(env.DB, ref) : null;
  return { order, cancelled: new URL(request.url).pathname.endsWith("/cancel") };
}

export default function PayReturn({ loaderData }: Route.ComponentProps) {
  const { order, cancelled } = loaderData;
  return (
    <main className="container-shell section-block">
      <h1>{cancelled ? "Плащането е отказано" : "Връщане от плащане"}</h1>
      <p>
        Потвърждението на плащането се извършва само след сървърна проверка на известието от myPOS.
        Достигането до тази страница не маркира поръчката като платена.
      </p>
      {order && <p>Поръчка {String(order.public_ref)}: плащане {String(order.payment_status)}</p>}
      {order && <p><Link to={`/order/${order.public_ref}`}>Към поръчката</Link></p>}
    </main>
  );
}
