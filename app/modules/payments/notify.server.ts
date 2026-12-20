import { parseDecimalToMinor } from "../commerce/money";
import { markPaid } from "../commerce/orders.server";
import { myposConfig, verifyMyposFields } from "./mypos.server";

export async function handleMyposNotify(request: Request, env: Env) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const form = await request.formData();
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) fields[key] = String(value);
  const eventKey = `${fields.OrderID || "unknown"}:${fields.IPC_Trnref || fields.RequestSTAN || "none"}:${fields.Signature || "nosig"}`;
  const existing = await env.DB.prepare("SELECT accepted FROM payment_events WHERE event_key = ?").bind(eventKey).first<{ accepted: number }>();
  if (existing) return new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } });

  const config = myposConfig(env);
  let signatureValid = false;
  if (config && fields.Signature) {
    try {
      signatureValid = await verifyMyposFields(fields, fields.Signature, config.publicCert);
    } catch {
      signatureValid = false;
    }
  }
  const amountMinor = fields.Amount ? parseDecimalToMinor(fields.Amount) : null;
  const order = fields.OrderID
    ? await env.DB.prepare("SELECT * FROM orders WHERE public_ref = ?").bind(fields.OrderID).first<{
      id: string; total_minor: number; payment_status: string;
    }>()
    : null;
  const amountOk = Boolean(order && amountMinor !== null && amountMinor === order.total_minor && fields.Currency === "EUR");
  const accepted = Boolean(signatureValid && amountOk && order);
  await env.DB.prepare(`
    INSERT INTO payment_events (payment_id, provider, event_key, signature_valid, accepted, summary)
    VALUES ((SELECT id FROM payment_transactions WHERE order_id = ?), 'mypos', ?, ?, ?, ?)
  `).bind(order?.id ?? null, eventKey, signatureValid ? 1 : 0, accepted ? 1 : 0,
    accepted ? "Verified myPOS notification" : "Rejected myPOS notification").run();
  if (accepted && order) {
    await markPaid(env.DB, env, order.id, fields.IPC_Trnref || eventKey, order.total_minor, "EUR");
  }
  if (!accepted) return new Response("Rejected", { status: 400, headers: { "Content-Type": "text/plain" } });
  return new Response("OK", { status: 200, headers: { "Content-Type": "text/plain" } });
}
