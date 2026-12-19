import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

type D1 = D1Database;

const PROBE_SQL = fs.readFileSync(
  path.resolve(process.cwd(), "migrations/probe/0001_probe_schema.sql"),
  "utf8",
);

function splitSql(sql: string): string[] {
  // Handles simple SQLite triggers (BEGIN ... END;) by tracking block depth.
  const statements: string[] = [];
  let current = "";
  let depth = 0;
  const lines = sql.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("--") || trimmed === "") {
      continue;
    }
    current += (current ? "\n" : "") + line;
    // detect BEGIN/END blocks (trigger bodies)
    if (/\bBEGIN\b/i.test(trimmed)) depth++;
    if (/\bEND\s*;\s*$/i.test(trimmed)) depth = Math.max(0, depth - 1);
    if (depth === 0 && trimmed.endsWith(";")) {
      statements.push(current.trim());
      current = "";
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

async function execSchema(db: D1) {
  const statements = splitSql(PROBE_SQL);
  for (const sql of statements) {
    await db.prepare(sql).run();
  }
}

async function seed(db: D1) {
  await db.batch([
    db.prepare("INSERT INTO probe_products (id, sku, name) VALUES (?, ?, ?)").bind("p1", "SKU-001", "Synthetic Tomato"),
    db.prepare("INSERT INTO probe_products (id, sku, name) VALUES (?, ?, ?)").bind("p2", "SKU-002", "Synthetic Pepper"),
    db.prepare("INSERT INTO probe_inventory (product_id, available_units) VALUES (?, ?)").bind("p1", 1),
    db.prepare("INSERT INTO probe_inventory (product_id, available_units) VALUES (?, ?)").bind("p2", 5),
  ]);
}

async function reset(db: D1) {
  await execSchema(db);
  await seed(db);
}

describe("D1 local capability probe (local Miniflare-backed binding, NOT remote D1)", () => {
  let dispose: (() => Promise<void>) | undefined;
  let db: D1;
  let persistPath: string;

  beforeAll(async () => {
    persistPath = fs.mkdtempSync(path.join(os.tmpdir(), "semence-d1-probe-"));
    const platform = await getPlatformProxy<{ DB: D1 }>({
      configPath: path.resolve(process.cwd(), "wrangler.jsonc"),
      persist: { path: persistPath },
    });
    db = platform.env.DB;
    dispose = () => platform.dispose();
  });

  afterAll(async () => {
    if (dispose) await dispose();
    if (persistPath && fs.existsSync(persistPath)) {
      fs.rmSync(persistPath, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await reset(db);
  });

  it("commits a batch on success", async () => {
    await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-ok", "req-ok", "2026-12-18T00:00:00Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-ok", "p2", 2),
    ]);

    const inv = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p2").first<{ available_units: number }>();
    const res = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE id = ?").bind("r-ok").first<{ c: number }>();
    expect(inv?.available_units).toBe(3);
    expect(res?.c).toBe(1);
  });

  it("rolls back previous statements when a later statement fails in the same batch", async () => {
    const before = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p2").first<{ available_units: number }>();

    const result = await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-bad", "req-bad", "2026-12-18T00:00:00Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-bad", "p2", 1),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-bad", "p2", 0), // units CHECK (units > 0) fails
    ]).then(() => ({ ok: true as const })).catch((e: unknown) => ({ ok: false as const, error: e }));

    expect(result.ok).toBe(false);

    const after = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p2").first<{ available_units: number }>();
    const reservation = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE id = ?").bind("r-bad").first<{ c: number }>();
    expect(after?.available_units).toBe(before?.available_units);
    expect(reservation?.c).toBe(0);
  });

  it("fails atomically when stock is insufficient (DB-level abort, not zero-rows-updated silent success)", async () => {
    const outcome = await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-over", "req-over", "2026-12-18T00:00:00Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-over", "p1", 2),
    ]).then(() => ({ ok: true as const })).catch((e: unknown) => ({ ok: false as const, error: e }));

    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(String(outcome.error)).toMatch(/insufficient_stock|constraint|SQLITE/i);
    }

    const inv = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p1").first<{ available_units: number }>();
    const reservations = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE id = ?").bind("r-over").first<{ c: number }>();
    expect(inv?.available_units).toBe(1);
    expect(reservations?.c).toBe(0);
  });

  it("allows only one concurrent reservation to claim the last available unit", async () => {
    const attempt = (id: string, ref: string) =>
      db.batch([
        db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind(id, ref, "2026-12-18T00:00:00Z"),
        db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind(id, "p1", 1),
      ]).then(() => ({ ok: true as const, id })).catch((e: unknown) => ({ ok: false as const, id, error: e }));

    const [a, b] = await Promise.all([attempt("r-race-a", "req-race-a"), attempt("r-race-b", "req-race-b")]);
    const successes = [a, b].filter((r) => r.ok);
    const failures = [a, b].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);

    const inv = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p1").first<{ available_units: number }>();
    const reservationCount = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE status = 'accepted'").first<{ c: number }>();
    expect(inv?.available_units).toBe(0);
    expect(reservationCount?.c).toBe(1);
  });

  it("rejects duplicate request references and leaves one reservation", async () => {
    const first = await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-dup-1", "req-dup", "2026-12-18T00:00:00Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-dup-1", "p2", 1),
    ]).then(() => ({ ok: true as const })).catch((e: unknown) => ({ ok: false as const, error: e }));
    expect(first.ok).toBe(true);

    const second = await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-dup-2", "req-dup", "2026-12-18T00:00:01Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-dup-2", "p2", 1),
    ]).then(() => ({ ok: true as const })).catch((e: unknown) => ({ ok: false as const, error: e }));
    expect(second.ok).toBe(false);

    const inv = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p2").first<{ available_units: number }>();
    const count = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE request_ref = ?").bind("req-dup").first<{ c: number }>();
    expect(inv?.available_units).toBe(4);
    expect(count?.c).toBe(1);
  });

  it("rolls back a multi-line reservation as a unit when a later line depletes stock past zero", async () => {
    const outcome = await db.batch([
      db.prepare("INSERT INTO probe_reservations (id, request_ref, status, created_at) VALUES (?, ?, 'accepted', ?)").bind("r-multi", "req-multi", "2026-12-18T00:00:00Z"),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-multi", "p2", 2),
      db.prepare("INSERT INTO probe_reservation_lines (reservation_id, product_id, units) VALUES (?, ?, ?)").bind("r-multi", "p1", 2),
    ]).then(() => ({ ok: true as const })).catch((e: unknown) => ({ ok: false as const, error: e }));

    expect(outcome.ok).toBe(false);

    const inv1 = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p1").first<{ available_units: number }>();
    const inv2 = await db.prepare("SELECT available_units FROM probe_inventory WHERE product_id = ?").bind("p2").first<{ available_units: number }>();
    const reservation = await db.prepare("SELECT COUNT(*) as c FROM probe_reservations WHERE id = ?").bind("r-multi").first<{ c: number }>();
    const lines = await db.prepare("SELECT COUNT(*) as c FROM probe_reservation_lines WHERE reservation_id = ?").bind("r-multi").first<{ c: number }>();

    expect(inv1?.available_units).toBe(1);
    expect(inv2?.available_units).toBe(5);
    expect(reservation?.c).toBe(0);
    expect(lines?.c).toBe(0);
  });
});
