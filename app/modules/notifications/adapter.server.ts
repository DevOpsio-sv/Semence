export type NotificationKind =
  | "order_confirmation" | "payment_confirmation" | "shipment_confirmation"
  | "tracking" | "cancellation" | "refund";

export type MailAdapter = {
  send(message: { to: string; subject: string; text: string }): Promise<void>;
};

export function mailAdapter(env: Env): MailAdapter | null {
  if (!env.NOTIFY_PROVIDER || !env.NOTIFY_API_KEY || !env.NOTIFY_FROM) return null;
  if (env.NOTIFY_PROVIDER === "log") {
    return {
      async send() {
        return;
      },
    };
  }
  return {
    async send(message) {
      const response = await fetch(env.NOTIFY_ENDPOINT || "https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.NOTIFY_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.NOTIFY_FROM,
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
      });
      if (!response.ok) throw new Error(`Notification provider failed (${response.status})`);
    },
  };
}

export async function queueNotification(db: D1Database, env: Env, input: {
  orderId: string;
  kind: NotificationKind;
  recipient: string;
  subject: string;
  text: string;
  allowLive: boolean;
}) {
  const id = crypto.randomUUID();
  const skip = !input.allowLive || env.SEMENCE_RUNTIME === "dev";
  await db.prepare(`
    INSERT INTO notification_log (id, order_id, kind, recipient, status)
    VALUES (?, ?, ?, ?, ?)
  `).bind(id, input.orderId, input.kind, input.recipient, skip ? "skipped_dev" : "queued").run();
  if (skip) return { id, status: "skipped_dev" as const };
  const adapter = mailAdapter(env);
  if (!adapter) {
    await db.prepare("UPDATE notification_log SET status = 'failed', last_error = ?, attempts = 1 WHERE id = ?")
      .bind("Notification provider is not configured.", id).run();
    return { id, status: "failed" as const };
  }
  try {
    await adapter.send({ to: input.recipient, subject: input.subject, text: input.text });
    await db.prepare("UPDATE notification_log SET status = 'sent', attempts = 1, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?")
      .bind(id).run();
    return { id, status: "sent" as const };
  } catch (error) {
    await db.prepare("UPDATE notification_log SET status = 'failed', last_error = ?, attempts = 1 WHERE id = ?")
      .bind(error instanceof Error ? error.message : "send failed", id).run();
    return { id, status: "failed" as const };
  }
}

export async function retryFailedNotifications(db: D1Database, env: Env) {
  if (env.SEMENCE_RUNTIME === "dev") return 0;
  const { results } = await db.prepare(`
    SELECT id, recipient, kind FROM notification_log WHERE status = 'failed' AND attempts < 5 LIMIT 20
  `).all<{ id: string; recipient: string; kind: string }>();
  const adapter = mailAdapter(env);
  if (!adapter) return 0;
  let sent = 0;
  for (const row of results ?? []) {
    try {
      await adapter.send({ to: row.recipient, subject: `Семенце: ${row.kind}`, text: `Известие ${row.kind}` });
      await db.prepare("UPDATE notification_log SET status = 'sent', attempts = attempts + 1 WHERE id = ?").bind(row.id).run();
      sent += 1;
    } catch (error) {
      await db.prepare("UPDATE notification_log SET attempts = attempts + 1, last_error = ? WHERE id = ?")
        .bind(error instanceof Error ? error.message : "retry failed", row.id).run();
    }
  }
  return sent;
}
