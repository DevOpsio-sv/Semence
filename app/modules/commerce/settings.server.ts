export type StoreSetting = {
  key: string;
  value: string | null;
  approval_status: "needs_merchant_approval" | "approved";
};

export async function getSettings(db: D1Database) {
  const { results } = await db.prepare("SELECT key, value, approval_status FROM store_settings").all<StoreSetting>();
  return Object.fromEntries((results ?? []).map((row) => [row.key, row])) as Record<string, StoreSetting>;
}

export function settingValue(settings: Record<string, StoreSetting>, key: string) {
  return settings[key]?.value ?? null;
}

export async function updateSetting(db: D1Database, key: string, value: string | null, approval: StoreSetting["approval_status"]) {
  await db.prepare(`
    UPDATE store_settings SET value = ?, approval_status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE key = ?
  `).bind(value, approval, key).run();
}
