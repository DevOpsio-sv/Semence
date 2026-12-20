import { useEffect, useState } from "react";
import { Form, data, redirect, useFetcher } from "react-router";
import type { Route } from "./+types/checkout";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { testAdaptersEnabled } from "../modules/runtime/environment.server";
import { ensureCart, loadCart } from "../modules/commerce/cart.server";
import { checkoutCookie } from "../modules/commerce/cookies.server";
import { formatEur } from "../modules/commerce/money";
import { createOrder, paymentMethods, quoteDelivery } from "../modules/commerce/orders.server";
import type { DeliveryMethod, PaymentMethod } from "../modules/commerce/orders.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";
import { getSettings } from "../modules/commerce/settings.server";
import { findSites, findStreets, speedyConfig } from "../modules/delivery/speedy.server";
import { resolveOfficeSelection } from "../modules/delivery/shipments.server";
import { SpeedyOfficeLocator } from "../components/SpeedyOfficeLocator";

export function headers() { return htmlSecurityHeaders(); }
export function meta() { return [{ title: "Плащане — Семенце" }]; }

function orderCookie(request: Request, ref: string, token: string) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `semence_order=${encodeURIComponent(`${ref}.${token}`)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secure}`;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const url = new URL(request.url);
  const options = purchaseOptions(env, request);
  const cartRef = await ensureCart(env.DB, request);
  const cart = await loadCart(env.DB, cartRef.id, options);
  if (!cart.lines.length || cart.issues.length) throw redirect("/cart");
  const settings = await getSettings(env.DB);
  const testAdapters = testAdaptersEnabled(env, url);
  const methods = paymentMethods(env, settings, testAdapters);
  const speedy = speedyConfig(env);
  let requestId = await checkoutCookie(request).parse(request.headers.get("Cookie"));
  const headers = new Headers();
  if (cartRef.setCookie) headers.append("Set-Cookie", cartRef.setCookie);
  if (typeof requestId !== "string" || requestId.length < 16) {
    requestId = crypto.randomUUID();
    headers.append("Set-Cookie", await checkoutCookie(request).serialize(requestId));
  }
  return data({
    cart, methods, requestId,
    deliveryReady: Boolean(speedy) || testAdapters,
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
  const intent = String(form.get("intent") || "order");
  const deliveryMethod = String(form.get("delivery_method") || "") as DeliveryMethod;
  const paymentMethod = String(form.get("payment_method") || "cod") as PaymentMethod;
  try {
    if (intent === "office") {
      const office = await resolveOfficeSelection(env, Number(form.get("office_id")), deliveryMethod === "speedy_locker" ? "APT" : "OFFICE");
      return data({ office: { id: String(office.id), name: office.name, address: office.address?.fullAddressString ?? "" } });
    }
    if (intent === "site") {
      const speedy = speedyConfig(env);
      if (!speedy) throw new Error("Доставката със Speedy временно не е налична.");
      const name = String(form.get("site_name") || "").trim();
      if (name.length < 2) throw new Error("Въведи поне два символа за населено място.");
      const sites = ((await findSites(speedy, name)).sites ?? []).slice(0, 20).map((site) => ({
        id: String(site.id), name: site.name, postCode: site.postCode ?? "",
      }));
      if (!sites.length) throw new Error("Населеното място не е намерено в Speedy.");
      return data({ sites });
    }
    if (intent === "street") {
      const speedy = speedyConfig(env);
      if (!speedy) throw new Error("Доставката със Speedy временно не е налична.");
      const siteId = Number(form.get("site_id"));
      const name = String(form.get("street") || "").trim();
      if (!Number.isInteger(siteId) || siteId < 1) throw new Error("Първо избери населено място.");
      if (name.length < 2) throw new Error("Въведи поне два символа за улица.");
      const streets = ((await findStreets(speedy, siteId, name)).streets ?? []).slice(0, 20).map((street) => ({
        id: String(street.id), name: street.name, type: street.type ?? "",
      }));
      if (!streets.length) throw new Error("Улицата не е намерена в Speedy.");
      return data({ streets });
    }
    if (intent === "quote") {
      const cart = await loadCart(env.DB, cartRef.id, purchaseOptions(env, request));
      const quote = await quoteDelivery(env.DB, env, cart, {
        deliveryMethod,
        officeId: String(form.get("office_id") || "") || undefined,
        siteId: String(form.get("site_id") || "") || undefined,
        siteName: String(form.get("site_name") || "") || undefined,
        address: String(form.get("address") || "") || undefined,
        postcode: String(form.get("postcode") || "") || undefined,
        street: String(form.get("street") || "") || undefined,
        streetId: String(form.get("street_id") || "") || undefined,
        streetNo: String(form.get("street_no") || "") || undefined,
        paymentMethod,
      }, testAdaptersEnabled(env, url));
      return data({ quote, subtotalMinor: cart.subtotalMinor, totalMinor: cart.subtotalMinor + quote.amountMinor });
    }
    const order = await createOrder(env.DB, env, cartRef.id, {
      name: String(form.get("name") || ""),
      email: String(form.get("email") || ""),
      phone: String(form.get("phone") || ""),
      deliveryMethod,
      officeId: String(form.get("office_id") || "") || undefined,
      officeName: String(form.get("office_name") || "") || undefined,
      siteId: String(form.get("site_id") || "") || undefined,
      siteName: String(form.get("site_name") || "") || undefined,
      address: String(form.get("address") || "") || undefined,
      postcode: String(form.get("postcode") || "") || undefined,
      street: String(form.get("street") || "") || undefined,
      streetId: String(form.get("street_id") || "") || undefined,
      streetNo: String(form.get("street_no") || "") || undefined,
      paymentMethod,
      invoiceRequested: form.get("invoice") === "1",
      invoiceCompany: String(form.get("invoice_company") || "") || undefined,
      invoiceEik: String(form.get("invoice_eik") || "") || undefined,
      invoiceVat: String(form.get("invoice_vat") || "") || undefined,
      invoiceAddress: String(form.get("invoice_address") || "") || undefined,
      legal: form.get("legal") === "1",
      requestId,
      acceptedDeliveryMinor: form.get("accepted_delivery_minor") ? Number(form.get("accepted_delivery_minor")) : undefined,
    }, { ...purchaseOptions(env, request), testAdapters: testAdaptersEnabled(env, url) });
    const ref = String(order.public_ref);
    const token = String(order.access_token || "");
    const headers = token ? { "Set-Cookie": orderCookie(request, ref, token) } : undefined;
    if (order.payment_method === "mypos_card") return redirect(`/pay/mypos/${ref}`, { headers });
    if (order.payment_method === "dev_test") return redirect(`/pay/test/${ref}`, { headers });
    return redirect(`/order/${ref}`, { headers });
  } catch (error) {
    return data({ error: error instanceof Error ? error.message : "Поръчката не беше създадена." }, { status: 400 });
  }
}

export default function CheckoutPage({ loaderData, actionData }: Route.ComponentProps) {
  const { cart, methods, requestId, deliveryReady } = loaderData;
  const officeFetcher = useFetcher<typeof action>();
  const siteFetcher = useFetcher<typeof action>();
  const streetFetcher = useFetcher<typeof action>();
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("speedy_office");
  const [officeId, setOfficeId] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteId, setSiteId] = useState("");
  const [street, setStreet] = useState("");
  const [streetId, setStreetId] = useState("");
  const quote = actionData && "quote" in actionData ? actionData : null;
  const office = officeFetcher.data && "office" in officeFetcher.data ? officeFetcher.data.office : null;
  const sites = siteFetcher.data && "sites" in siteFetcher.data ? siteFetcher.data.sites : [];
  const streets = streetFetcher.data && "streets" in streetFetcher.data ? streetFetcher.data.streets : [];
  const error = (actionData && "error" in actionData && actionData.error)
    || (officeFetcher.data && "error" in officeFetcher.data && officeFetcher.data.error)
    || (siteFetcher.data && "error" in siteFetcher.data && siteFetcher.data.error)
    || (streetFetcher.data && "error" in streetFetcher.data && streetFetcher.data.error)
    || null;

  useEffect(() => {
    if (office) {
      setOfficeId(office.id);
      setOfficeName(office.name);
    }
  }, [office]);

  const locatorType = deliveryMethod === "speedy_locker" ? "APT" : "OFFICE";

  return (
    <main className="container-shell section-block commerce-page checkout-page">
      <h1>Плащане</h1>
      {error && <p className="commerce-error" role="alert">{error}</p>}
      <div className="checkout-layout">
        <Form method="post" className="checkout-form">
          <input type="hidden" name="request_id" value={requestId} />
          <input type="hidden" name="office_id" value={officeId} />
          <input type="hidden" name="office_name" value={officeName} />
          <input type="hidden" name="site_id" value={siteId} />
          <input type="hidden" name="street_id" value={streetId} />
          {quote && <input type="hidden" name="accepted_delivery_minor" value={quote.quote.amountMinor} />}
          <fieldset>
            <legend>Данни за клиента</legend>
            <label>Име и фамилия<input name="name" required minLength={2} autoComplete="name" /></label>
            <label>Имейл<input name="email" type="email" required autoComplete="email" /></label>
            <label>Телефон<input name="phone" required autoComplete="tel" /></label>
          </fieldset>
          <fieldset>
            <legend>Доставка със Speedy</legend>
            <label><input type="radio" name="delivery_method" value="speedy_office" checked={deliveryMethod === "speedy_office"} onChange={() => { setDeliveryMethod("speedy_office"); setOfficeId(""); setOfficeName(""); }} /> До офис на Speedy</label>
            <label><input type="radio" name="delivery_method" value="speedy_locker" checked={deliveryMethod === "speedy_locker"} onChange={() => { setDeliveryMethod("speedy_locker"); setOfficeId(""); setOfficeName(""); }} /> До автомат на Speedy</label>
            <label><input type="radio" name="delivery_method" value="speedy_address" checked={deliveryMethod === "speedy_address"} onChange={() => setDeliveryMethod("speedy_address")} /> До адрес</label>
            {!deliveryReady && (
              <p className="commerce-note">Доставката временно не е налична. Моля, опитай по-късно или се свържи с нас.</p>
            )}
            {deliveryMethod !== "speedy_address" && (
              <SpeedyOfficeLocator
                officeType={locatorType}
                selectedOfficeId={officeId}
                selectedOfficeName={officeName}
                onSelect={(id) => {
                  setOfficeId(String(id));
                  officeFetcher.submit({ intent: "office", request_id: requestId, office_id: String(id), delivery_method: deliveryMethod }, { method: "post" });
                }}
              />
            )}
            {deliveryMethod === "speedy_address" && (
              <>
                <label>Населено място
                  <input name="site_name" value={siteName} onChange={(event) => { setSiteName(event.target.value); setSiteId(""); setStreetId(""); }} autoComplete="address-level2" />
                </label>
                <p>
                  <button className="btn-secondary" type="button" onClick={() => siteFetcher.submit({ intent: "site", request_id: requestId, site_name: siteName }, { method: "post" })}>
                    Търси населено място
                  </button>
                </p>
                {!!sites.length && (
                  <label>Избрано място
                    <select value={siteId} onChange={(event) => {
                      const selected = sites.find((site) => site.id === event.target.value);
                      setSiteId(event.target.value);
                      if (selected) setSiteName(selected.name);
                      setStreetId("");
                    }}>
                      <option value="">Избери</option>
                      {sites.map((site) => <option key={site.id} value={site.id}>{site.name}{site.postCode ? ` · ${site.postCode}` : ""}</option>)}
                    </select>
                  </label>
                )}
                <label>Улица
                  <input name="street" value={street} onChange={(event) => { setStreet(event.target.value); setStreetId(""); }} autoComplete="address-line1" />
                </label>
                <p>
                  <button className="btn-secondary" type="button" onClick={() => streetFetcher.submit({ intent: "street", request_id: requestId, site_id: siteId, street }, { method: "post" })}>
                    Търси улица
                  </button>
                </p>
                {!!streets.length && (
                  <label>Избрана улица
                    <select value={streetId} onChange={(event) => {
                      const selected = streets.find((item) => item.id === event.target.value);
                      setStreetId(event.target.value);
                      if (selected) setStreet(selected.name);
                    }}>
                      <option value="">Избери</option>
                      {streets.map((item) => <option key={item.id} value={item.id}>{item.type ? `${item.type} ${item.name}` : item.name}</option>)}
                    </select>
                  </label>
                )}
                <label>Номер<input name="street_no" /></label>
                <label>Пощенски код<input name="postcode" autoComplete="postal-code" /></label>
                <label>Уточнение<input name="address" autoComplete="address-line2" /></label>
              </>
            )}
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
            Потвърждавам условията за поръчка.
          </label>
          <p>
            <button className="btn-secondary" type="submit" name="intent" value="quote" formNoValidate>Изчисли доставка</button>
          </p>
          <button className="btn-primary" type="submit" name="intent" value="order" disabled={!quote}>Потвърди поръчката</button>
        </Form>
        <aside className="checkout-summary">
          <h2>Обобщение</h2>
          <ul>{cart.lines.map((line) => <li key={line.sku}>{line.product_name} × {line.quantity} — {formatEur(line.line_total_minor)}</li>)}</ul>
          <p>Междинна сума: {formatEur(cart.subtotalMinor)}</p>
          {quote ? (
            <>
              <p>Доставка: {quote.quote.note === "Безплатна доставка със Спиди" ? "Безплатна" : formatEur(quote.quote.amountMinor)}</p>
              {quote.quote.note && <p className="commerce-note">{quote.quote.note}</p>}
              <p><strong>Общо: {formatEur(quote.totalMinor)}</strong></p>
            </>
          ) : (
            <p>Изчисли доставката, за да видиш крайната сума.</p>
          )}
        </aside>
      </div>
    </main>
  );
}
