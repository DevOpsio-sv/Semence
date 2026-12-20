import { createRequestHandler, RouterContextProvider } from "react-router";
import { cataloguePreview } from "../app/modules/catalogue/preview-context.server";
import { serveCatalogueMedia } from "../app/modules/catalogue/media-route.server";
import { mediaPath } from "../app/modules/catalogue/public-data";
import { cloudflareEnv } from "../app/modules/admin/context.server";
import { catalogueStorefrontEnabled } from "../app/modules/runtime/environment.server";
import { handleMyposNotify } from "../app/modules/payments/notify.server";
import { expireReservations } from "../app/modules/commerce/orders.server";
import { retryFailedNotifications } from "../app/modules/notifications/adapter.server";
import { syncActiveShipments } from "../app/modules/delivery/shipments.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith(`${mediaPath}/`)) {
      return serveCatalogueMedia(request, env);
    }
    if (url.pathname === "/pay/mypos/notify") {
      return handleMyposNotify(request, env);
    }
    const context = new RouterContextProvider();
    context.set(cloudflareEnv, env);
    if (catalogueStorefrontEnabled(env, url, { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE })) {
      context.set(cataloguePreview, env.DB);
    }
    return requestHandler(request, context);
  },
  async scheduled(_event, env) {
    await expireReservations(env.DB);
    await retryFailedNotifications(env.DB, env);
    await syncActiveShipments(env.DB, env);
  },
} satisfies ExportedHandler<Env>;
