import {
  cancelShipment,
  createShipment,
  findParcelsByRef,
  getOffice,
  printShipment,
  speedyConfig,
  SpeedyError,
  trackShipment,
} from "./speedy.server";

type OrderRow = {
  id: string;
  public_ref: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_method: string;
  delivery_office_id: string | null;
  delivery_site_id: string | null;
  delivery_address: string | null;
  delivery_postcode: string | null;
  delivery_street: string | null;
  delivery_street_no: string | null;
  delivery_service_id: string | null;
  delivery_weight_g: number | null;
  payment_method: string;
  payment_status: string;
  total_minor: number;
  order_status: string;
};

function mapTrackStatus(code: number | undefined) {
  if (code === -14) return "delivered";
  if (code === 124) return "returned";
  if (code === 128) return "cancelled";
  return "in_transit";
}

async function loadOrder(db: D1Database, orderId: string) {
  const order = await db.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<OrderRow>();
  if (!order) throw new Error("Поръчката не е намерена.");
  return order;
}

export async function createOrderShipment(db: D1Database, env: Env, orderId: string, _actor: string) {
  const order = await loadOrder(db, orderId);
  if (order.payment_method === "mypos_card" && order.payment_status !== "paid") {
    throw new Error("Товарителница се създава само след потвърдено онлайн плащане.");
  }
  if (order.order_status === "cancelled") throw new Error("Поръчката е анулирана.");
  const existing = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(orderId).first<{
    id: string; provider_shipment_id: string | null; operation_state: string;
  }>();
  if (existing?.provider_shipment_id && existing.operation_state !== "cancelled") {
    return existing;
  }
  if (existing?.operation_state === "creating" || existing?.operation_state === "ambiguous") {
    const reconciled = await reconcileShipment(db, env, order);
    if (reconciled) return reconciled;
    throw new Error("Създаването на товарителница е в неопределено състояние. Изчакай синхронизация.");
  }

  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Speedy не е конфигуриран.");
  if (!order.delivery_service_id || !order.delivery_weight_g) {
    throw new Error("Липсват услуга или тегло за създаване на товарителница.");
  }

  const inFlight = await db.prepare(`
    SELECT id FROM shipment_operations
    WHERE order_id = ? AND kind = 'create' AND status = 'started'
    ORDER BY created_at DESC LIMIT 1
  `).bind(orderId).first<{ id: string }>();
  if (inFlight) throw new Error("Товарителницата вече се създава.");

  const operationId = crypto.randomUUID();
  const requestId = `create:${orderId}:${operationId}`;
  await db.prepare(`
    INSERT INTO shipment_operations (id, order_id, kind, request_id, status)
    VALUES (?, ?, 'create', ?, 'started')
  `).bind(operationId, orderId, requestId).run();

  const shipmentRowId = existing?.id ?? crypto.randomUUID();
  if (!existing) {
    await db.prepare(`
      INSERT INTO shipments (id, order_id, provider, status, operation_state, service_id)
      VALUES (?, ?, 'speedy', 'failed', 'creating', ?)
    `).bind(shipmentRowId, orderId, order.delivery_service_id).run();
  } else {
    await db.prepare("UPDATE shipments SET operation_state = 'creating', last_error = NULL WHERE id = ?").bind(existing.id).run();
  }

  const recipient = order.delivery_office_id
    ? {
      clientName: order.customer_name,
      privatePerson: true,
      phone1: { number: order.customer_phone },
      email: order.customer_email,
      pickupOfficeId: Number(order.delivery_office_id),
    }
    : {
      clientName: order.customer_name,
      privatePerson: true,
      phone1: { number: order.customer_phone },
      email: order.customer_email,
      address: {
        countryId: 100,
        siteId: Number(order.delivery_site_id),
        postCode: order.delivery_postcode,
        streetName: order.delivery_street,
        streetNo: order.delivery_street_no,
        addressNote: order.delivery_address,
      },
    };

  try {
    const created = await createShipment(speedy, {
      recipient,
      service: {
        serviceId: Number(order.delivery_service_id),
        autoAdjustPickupDate: true,
        ...(order.payment_method === "cod"
          ? { additionalServices: { cod: { amount: order.total_minor / 100, processingType: "CASH" } } }
          : {}),
      },
      content: {
        parcelsCount: 1,
        totalWeight: order.delivery_weight_g / 1000,
        contents: "СЕМЕНА",
        package: "BOX",
      },
      payment: { courierServicePayer: "SENDER" },
      ref1: order.public_ref,
    });
    const shipmentId = String(created.id || "");
    const parcelIds = (created.parcels ?? []).map((parcel) => parcel.id).filter(Boolean);
    if (!shipmentId) throw new SpeedyError("Speedy не върна номер на товарителница.");
    await db.batch([
      db.prepare(`
        UPDATE shipments SET provider_shipment_id = ?, tracking_number = ?, parcel_ids = ?, status = 'created',
          operation_state = 'created', last_error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE order_id = ?
      `).bind(shipmentId, parcelIds[0] || shipmentId, JSON.stringify(parcelIds), orderId),
      db.prepare("UPDATE orders SET shipment_status = 'created', order_status = 'ready_for_shipment', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(orderId),
      db.prepare("UPDATE shipment_operations SET status = 'succeeded', provider_ref = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(shipmentId, operationId),
    ]);
    return db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(orderId).first();
  } catch (error) {
    const ambiguous = error instanceof SpeedyError && /навреме|недостъпна/.test(error.message);
    await db.prepare(`
      UPDATE shipments SET operation_state = ?, last_error = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE order_id = ?
    `).bind(ambiguous ? "ambiguous" : "failed", error instanceof Error ? error.message : "create failed", orderId).run();
    await db.prepare(`
      UPDATE shipment_operations SET status = ?, error_summary = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
    `).bind(ambiguous ? "ambiguous" : "failed", error instanceof Error ? error.message : "create failed", operationId).run();
    if (ambiguous) {
      const reconciled = await reconcileShipment(db, env, order);
      if (reconciled) return reconciled;
    }
    throw error;
  }
}

async function reconcileShipment(db: D1Database, env: Env, order: OrderRow) {
  const speedy = speedyConfig(env);
  if (!speedy) return null;
  try {
    const found = await findParcelsByRef(speedy, order.public_ref);
    const barcode = found.barcodes?.[0] || found.parcels?.[0]?.shipmentId || found.parcels?.[0]?.id;
    if (!barcode) return null;
    await db.prepare(`
      UPDATE shipments SET provider_shipment_id = ?, tracking_number = ?, status = 'created', operation_state = 'created',
        last_error = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE order_id = ?
    `).bind(String(barcode), String(barcode), order.id).run();
    await db.prepare("UPDATE orders SET shipment_status = 'created' WHERE id = ?").bind(order.id).run();
    return db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(order.id).first();
  } catch {
    return null;
  }
}

export async function cancelOrderShipment(db: D1Database, env: Env, orderId: string, comment: string) {
  const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(orderId).first<{
    provider_shipment_id: string | null; operation_state: string;
  }>();
  if (!shipment?.provider_shipment_id) throw new Error("Няма товарителница за анулиране.");
  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Speedy не е конфигуриран.");
  await db.prepare("UPDATE shipments SET operation_state = 'cancelling' WHERE order_id = ?").bind(orderId).run();
  await cancelShipment(speedy, shipment.provider_shipment_id, comment || "Анулирана от администратор");
  await db.batch([
    db.prepare(`
      UPDATE shipments SET status = 'cancelled', operation_state = 'cancelled',
        cancelled_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE order_id = ?
    `).bind(orderId),
    db.prepare("UPDATE orders SET shipment_status = 'cancelled' WHERE id = ?").bind(orderId),
  ]);
}

export async function downloadWaybill(db: D1Database, env: Env, orderId: string) {
  const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(orderId).first<{
    id: string; provider_shipment_id: string | null; tracking_number: string | null; parcel_ids: string | null; label_r2_key: string | null;
  }>();
  if (!shipment?.provider_shipment_id) throw new Error("Няма товарителница.");
  if (shipment.label_r2_key && env.MEDIA) {
    const stored = await env.MEDIA.get(shipment.label_r2_key);
    if (stored) return new Uint8Array(await stored.arrayBuffer());
  }
  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Speedy не е конфигуриран.");
  const parcelIds = shipment.parcel_ids ? JSON.parse(shipment.parcel_ids) as string[] : [shipment.tracking_number || shipment.provider_shipment_id];
  const pdf = await printShipment(speedy, parcelIds);
  const key = `labels/${orderId}.pdf`;
  if (env.MEDIA) await env.MEDIA.put(key, pdf, { httpMetadata: { contentType: "application/pdf" } });
  await db.prepare("UPDATE shipments SET label_r2_key = ? WHERE order_id = ?").bind(key, orderId).run();
  return pdf;
}

export async function refreshShipmentTracking(db: D1Database, env: Env, orderId: string) {
  const shipment = await db.prepare("SELECT * FROM shipments WHERE order_id = ?").bind(orderId).first<{
    id: string; tracking_number: string | null; provider_shipment_id: string | null; parcel_ids: string | null; status: string;
  }>();
  if (!shipment?.provider_shipment_id) throw new Error("Няма пратка за проследяване.");
  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Speedy не е конфигуриран.");
  const parcelIds = shipment.parcel_ids ? JSON.parse(shipment.parcel_ids) as string[] : [shipment.tracking_number || shipment.provider_shipment_id];
  const tracked = await trackShipment(speedy, parcelIds, false);
  const parcel = tracked.parcels?.[0];
  if (parcel?.error?.message) throw new SpeedyError(parcel.error.message);
  let mapped = shipment.status;
  for (const operation of parcel?.operations ?? []) {
    const eventKey = `${shipment.id}:${operation.dateTime || ""}:${operation.operationCode || ""}:${operation.description || ""}`;
    await db.prepare(`
      INSERT OR IGNORE INTO shipment_events (shipment_id, event_key, operation_code, description, place, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(shipment.id, eventKey, operation.operationCode ?? null, operation.description || "Събитие", operation.place ?? null, operation.dateTime ?? null).run();
    mapped = mapTrackStatus(operation.operationCode);
  }
  const orderStatus = mapped === "delivered" ? "delivered" : mapped === "returned" ? "returned" : mapped === "cancelled" ? "cancelled" : "shipped";
  await db.batch([
    db.prepare("UPDATE shipments SET status = ?, last_sync_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").bind(mapped, shipment.id),
    db.prepare("UPDATE orders SET shipment_status = ?, order_status = CASE WHEN order_status IN ('cancelled','returned','delivered') THEN order_status ELSE ? END WHERE id = ?")
      .bind(mapped === "in_transit" ? "in_transit" : mapped, orderStatus, orderId),
  ]);
  return tracked;
}

export async function syncActiveShipments(db: D1Database, env: Env) {
  const speedy = speedyConfig(env);
  if (!speedy) return 0;
  const { results } = await db.prepare(`
    SELECT order_id FROM shipments
    WHERE provider = 'speedy' AND status IN ('created', 'in_transit') AND operation_state = 'created'
    ORDER BY COALESCE(last_sync_at, created_at) ASC LIMIT 10
  `).all<{ order_id: string }>();
  let synced = 0;
  for (const row of results ?? []) {
    try {
      await refreshShipmentTracking(db, env, row.order_id);
      synced += 1;
    } catch {
      // Temporary Speedy failures are retried on the next cron run.
    }
  }
  return synced;
}

export async function resolveOfficeSelection(env: Env, officeId: number, expected: "OFFICE" | "APT") {
  const speedy = speedyConfig(env);
  if (!speedy) throw new Error("Доставката със Speedy временно не е налична.");
  const office = await getOffice(speedy, officeId);
  if (expected === "APT" && office.type && office.type !== "APT") throw new Error("Избраният пункт не е автомат на Speedy.");
  if (expected === "OFFICE" && office.type === "APT") throw new Error("Избраният пункт е автомат. Избери доставка до автомат.");
  return office;
}
