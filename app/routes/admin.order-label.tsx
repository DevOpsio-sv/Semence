import type { Route } from "./+types/admin.order-label";
import { adminContext } from "../modules/admin/ui.server";
import { downloadWaybill } from "../modules/delivery/shipments.server";
import { audit } from "../modules/admin/auth.server";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { db, user, env } = await adminContext(context, request);
  const pdf = await downloadWaybill(db, env, params.id);
  await audit(db, { actor: user, action: "shipment.print", entityType: "order", entityId: params.id, summary: "Изтеглена товарителница" });
  const print = new URL(request.url).searchParams.get("print") === "1";
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${print ? "inline" : "attachment"}; filename="waybill-${params.id}.pdf"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
