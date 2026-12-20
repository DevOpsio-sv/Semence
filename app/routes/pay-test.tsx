import { Form, redirect } from "react-router";
import type { Route } from "./+types/pay-test";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { testAdaptersEnabled } from "../modules/runtime/environment.server";
import { getOrderByRef, markPaid } from "../modules/commerce/orders.server";
import { formatEur } from "../modules/commerce/money";

export function headers() { return htmlSecurityHeaders(); }

export async function loader({ params, request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  if (!testAdaptersEnabled(env, new URL(request.url))) throw new Response(null, { status: 404 });
  const order = await getOrderByRef(env.DB, params.ref);
  if (!order || order.payment_method !== "dev_test") throw new Response(null, { status: 404 });
  return { order };
}

export async function action({ params, request, context }: Route.ActionArgs) {
  const env = context.get(cloudflareEnv);
  if (!testAdaptersEnabled(env, new URL(request.url))) throw new Response(null, { status: 404 });
  const order = await getOrderByRef(env.DB, params.ref);
  if (!order) throw new Response(null, { status: 404 });
  const form = await request.formData();
  if (form.get("result") === "fail") {
    await env.DB.prepare("UPDATE orders SET payment_status = 'failed' WHERE id = ?").bind(order.id).run();
    return redirect(`/order/${params.ref}`);
  }
  await markPaid(env.DB, env, String(order.id), `DEV-TEST-${params.ref}`, Number(order.total_minor), "EUR");
  return redirect(`/order/${params.ref}`);
}

export default function PayTest({ loaderData }: Route.ComponentProps) {
  const { order } = loaderData;
  return (
    <main className="container-shell section-block commerce-page">
      <h1>DEV тестово плащане</h1>
      <p>Това не е страница на myPOS и не обработва карти. Сума: {formatEur(Number(order.total_minor))}</p>
      <Form method="post">
        <button className="btn-primary" name="result" value="ok" type="submit">Симулирай успешно тестово плащане</button>
        <button className="btn-secondary" name="result" value="fail" type="submit">Симулирай неуспешно плащане</button>
      </Form>
    </main>
  );
}
