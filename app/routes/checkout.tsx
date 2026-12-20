import { Form, Link, data, redirect } from "react-router";
import type { Route } from "./+types/checkout";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { cataloguePreviewEnabled, testAdaptersEnabled } from "../modules/runtime/environment.server";
import { ensureCart, loadCart } from "../modules/commerce/cart.server";
import { checkoutCookie } from "../modules/commerce/cookies.server";
import { formatEur } from "../modules/commerce/money";
import { createOrder, paymentMethods } from "../modules/commerce/orders.server";
import type { DeliveryMethod, PaymentMethod } from "../modules/commerce/orders.server";
import { getSettings } from "../modules/commerce/settings.server";
import { findOffices, findSites, speedyConfig } from "../modules/delivery/speedy.server";

export function headers() { return htmlSecurityHeaders(); }
export function meta() { return [{ title: "Плащане — Семенце" }]; }

function allowDraft(env: Env, request: Request) {
  return cataloguePreviewEnabled(env, new URL(request.url), { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE });
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const url = new URL(request.url);
  const cartRef = await ensureCart(env.DB, request);
  const cart = await loadCart(env.DB, cartRef.id, allowDraft(env, request));
  if (!cart.lines.length) throw redirect("/cart");
  const settings = await getSettings(env.DB);
  const testAdapters = testAdaptersEnabled(env, url);
  const methods = paymentMethods(env, settings, testAdapters);
  const speedy = speedyConfig(env);
  const siteQuery = (url.searchParams.get("site") || "").trim();
  let sites: { id: number; name: string }[] = [];
  let offices: { id: number; name: string }[] = [];
  if (speedy && siteQuery) {
    try {
      sites = (await findSites(speedy, siteQuery)).sites ?? [];
      const siteId = Number(url.searchParams.get("siteId") || sites[0]?.id);
      if (siteId) offices = (await findOffices(speedy, { siteId, apt: url.searchParams.get("delivery") === "speedy_locker" })).offices ?? [];
    } catch {
      sites = [];
    }
  }
  let requestId = await checkoutCookie(request).parse(request.headers.get("Cookie"));
  const headers = new Headers();
  if (cartRef.setCookie) headers.append("Set-Cookie", cartRef.setCookie);
  if (typeof requestId !== "string" || requestId.length < 16) {
    requestId = crypto.randomUUID();
    headers.append("Set-Cookie", await checkoutCookie(request).serialize(requestId));
  }
  return data({
    cart, methods, sites, offices, siteQuery, requestId, testAdapters,
    speedyReady: Boolean(speedy),
  }, { headers });
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.get(cloudflareEnv);
  const url = new URL(request.url);
  const form = await request.formData();
  const cartRef = await ensureCart(env.DB, request);
  const cookieId = await checkoutCookie(request).parse(request.headers.get("Cookie"));
  const requestId = String(form.get("request_id") || "");
  if (typeof cookieId !== "string" || cookieId !== requestId) {
    return data({ error: "Заявката за плащане е невалидна. Презареди страницата." }, { status: 400 });
  }
  try {
    const order = await createOrder(env.DB, env, cartRef.id, {
      name: String(form.get("name") || ""),
      email: String(form.get("email") || ""),
      phone: String(form.get("phone") || ""),
      deliveryMethod: String(form.get("delivery_method") || "") as DeliveryMethod,
      officeId: String(form.get("office_id") || "") || undefined,
      officeName: String(form.get("office_name") || "") || undefined,
      siteId: String(form.get("site_id") || "") || undefined,
      siteName: String(form.get("site_name") || "") || undefined,
      address: String(form.get("address") || "") || undefined,
      postcode: String(form.get("postcode") || "") || undefined,
      paymentMethod: String(form.get("payment_method") || "") as PaymentMethod,
      invoiceRequested: form.get("invoice") === "1",
      invoiceCompany: String(form.get("invoice_company") || "") || undefined,
      invoiceEik: String(form.get("invoice_eik") || "") || undefined,
      invoiceVat: String(form.get("invoice_vat") || "") || undefined,
      invoiceAddress: String(form.get("invoice_address") || "") || undefined,
      legal: form.get("legal") === "1",
      requestId,
    }, { allowDraft: allowDraft(env, request), testAdapters: testAdaptersEnabled(env, url) });
    const ref = String(order.public_ref);
    if (order.payment_method === "mypos_card") return redirect(`/pay/mypos/${ref}`);
    if (order.payment_method === "dev_test") return redirect(`/pay/test/${ref}`);
    return redirect(`/order/${ref}`);
  } catch (error) {
    return data({ error: error instanceof Error ? error.message : "Поръчката не беше създадена." }, { status: 400 });
  }
}

export default function CheckoutPage({ loaderData, actionData }: Route.ComponentProps) {
  const { cart, methods, sites, offices, siteQuery, requestId, speedyReady, testAdapters } = loaderData;
  return (
    <main className="container-shell section-block commerce-page checkout-page">
      <h1>Плащане</h1>
      {actionData && "error" in actionData && <p className="commerce-error" role="alert">{actionData.error}</p>}
      <div className="checkout-layout">
        <Form method="post" className="checkout-form">
          <input type="hidden" name="request_id" value={requestId} />
          <fieldset>
            <legend>Данни за клиента</legend>
            <label>Име и фамилия<input name="name" required minLength={2} autoComplete="name" /></label>
            <label>Имейл<input name="email" type="email" required autoComplete="email" /></label>
            <label>Телефон<input name="phone" required autoComplete="tel" /></label>
          </fieldset>
          <fieldset>
            <legend>Доставка със Speedy</legend>
            <label><input type="radio" name="delivery_method" value="speedy_office" defaultChecked /> До офис на Speedy</label>
            <label><input type="radio" name="delivery_method" value="speedy_locker" /> До автомат на Speedy</label>
            <label><input type="radio" name="delivery_method" value="speedy_address" /> До адрес</label>
            {!speedyReady && (
              <p className="commerce-note">
                Speedy все още не е конфигуриран. {testAdapters ? "В DEV може да се използва тестова доставка без реална товарителница." : "Доставката е недостъпна."}
              </p>
            )}
            <label>Населено място<input name="site_name" defaultValue={siteQuery} /></label>
            <p><Link to={`/checkout?site=${encodeURIComponent(siteQuery || "София")}`}>Търси населено място</Link></p>
            {!!sites.length && (
              <label>Избрано място
                <select name="site_id">{sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select>
              </label>
            )}
            {!!offices.length && (
              <label>Офис / автомат
                <select name="office_id">{offices.map((office) => <option key={office.id} value={office.id}>{office.name}</option>)}</select>
              </label>
            )}
            <label>Адрес<input name="address" autoComplete="street-address" /></label>
            <label>Пощенски код<input name="postcode" autoComplete="postal-code" /></label>
            <label>Име на офис (ако е известно)<input name="office_name" /></label>
          </fieldset>
          <fieldset>
            <legend>Плащане</legend>
            {methods.map((method) => (
              <label key={method.id}>
                <input type="radio" name="payment_method" value={method.id} disabled={!method.available} defaultChecked={method.available && method.id === (methods.find((m) => m.available)?.id)} />
                {method.label}
                {method.note && <small> {method.note}</small>}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Фактура</legend>
            <label><input type="checkbox" name="invoice" value="1" /> Искам фактура</label>
            <label>Фирма<input name="invoice_company" /></label>
            <label>ЕИК<input name="invoice_eik" /></label>
            <label>ДДС номер<input name="invoice_vat" /></label>
            <label>Адрес за фактура<input name="invoice_address" /></label>
          </fieldset>
          <label className="legal-check">
            <input type="checkbox" name="legal" value="1" required />
            Потвърждавам, че съм запознат с условията за поръчка. Правните текстове в DEV очакват одобрение и не са представени като окончателни.
          </label>
          <button className="btn-primary" type="submit">Потвърди поръчката</button>
        </Form>
        <aside className="checkout-summary">
          <h2>Обобщение</h2>
          <ul>{cart.lines.map((line) => <li key={line.sku}>{line.product_name} × {line.quantity} — {formatEur(line.line_total_minor)}</li>)}</ul>
          <p>Междинна сума: {formatEur(cart.subtotalMinor)}</p>
          <p>Доставката се потвърждава на сървъра при изпращане.</p>
        </aside>
      </div>
    </main>
  );
}
