import { Form, Link, data, redirect } from "react-router";
import type { Route } from "./+types/cart";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { cataloguePreviewEnabled } from "../modules/runtime/environment.server";
import { addToCart, ensureCart, loadCart, updateCartItem } from "../modules/commerce/cart.server";
import { formatEur } from "../modules/commerce/money";

export function headers() { return htmlSecurityHeaders(); }
export function meta() { return [{ title: "Количка — Семенце" }]; }

function allowDraft(env: Env, request: Request) {
  return cataloguePreviewEnabled(env, new URL(request.url), { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE });
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  if (!env?.DB) throw new Response("Количката не е налична.", { status: 503 });
  const cart = await ensureCart(env.DB, request);
  const view = await loadCart(env.DB, cart.id, allowDraft(env, request));
  const headers = cart.setCookie ? { "Set-Cookie": cart.setCookie } : undefined;
  return data({ cart: view }, { headers });
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.get(cloudflareEnv);
  const cart = await ensureCart(env.DB, request);
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const headers = cart.setCookie ? { "Set-Cookie": cart.setCookie } : undefined;
  try {
    if (intent === "add") {
      await addToCart(env.DB, cart.id, String(form.get("sku") || ""), Number(form.get("quantity") || 1), allowDraft(env, request));
      return redirect("/cart", { headers });
    }
    if (intent === "update") {
      await updateCartItem(env.DB, cart.id, String(form.get("sku") || ""), Number(form.get("quantity") || 0), allowDraft(env, request));
      return redirect("/cart", { headers });
    }
    if (intent === "remove") {
      await updateCartItem(env.DB, cart.id, String(form.get("sku") || ""), 0, allowDraft(env, request));
      return redirect("/cart", { headers });
    }
  } catch (error) {
    const view = await loadCart(env.DB, cart.id, allowDraft(env, request));
    return data({ cart: view, error: error instanceof Error ? error.message : "Грешка" }, { headers, status: 400 });
  }
  return redirect("/cart", { headers });
}

export default function CartPage({ loaderData, actionData }: Route.ComponentProps) {
  const cart = actionData && "cart" in actionData ? actionData.cart : loaderData.cart;
  const error = actionData && "error" in actionData ? actionData.error : null;
  return (
    <main className="container-shell section-block commerce-page">
      <h1>Количка</h1>
      {error && <p className="commerce-error" role="alert">{error}</p>}
      {cart.issues.map((issue) => <p key={issue} className="commerce-error" role="alert">{issue}</p>)}
      {!cart.lines.length ? (
        <p>Количката е празна. <Link to="/shop">Към каталога</Link></p>
      ) : (
        <>
          <ul className="cart-lines">
            {cart.lines.map((line) => (
              <li key={line.sku} className="cart-line">
                <div>
                  <strong>{line.product_name}</strong>
                  <p>{line.sku} · {formatEur(line.price_minor ?? 0)}</p>
                </div>
                <Form method="post" className="cart-qty">
                  <input type="hidden" name="intent" value="update" />
                  <input type="hidden" name="sku" value={line.sku} />
                  <label>Количество
                    <input name="quantity" type="number" min={1} max={99} defaultValue={line.quantity} />
                  </label>
                  <button className="btn-secondary" type="submit">Обнови</button>
                </Form>
                <Form method="post">
                  <input type="hidden" name="intent" value="remove" />
                  <input type="hidden" name="sku" value={line.sku} />
                  <button className="text-action" type="submit">Премахни</button>
                </Form>
                <strong>{formatEur(line.line_total_minor)}</strong>
              </li>
            ))}
          </ul>
          <p className="cart-subtotal">Междинна сума: <strong>{formatEur(cart.subtotalMinor)}</strong></p>
          <p>Доставката се изчислява при плащане след избор на Speedy.</p>
          <Link className="btn-primary" to="/checkout">Към плащане</Link>
        </>
      )}
    </main>
  );
}
