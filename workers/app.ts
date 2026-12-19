import { createRequestHandler, RouterContextProvider } from "react-router";
import { cataloguePreview } from "../app/modules/catalogue/preview-context.server";
import { previewMode } from "../app/modules/catalogue/public-data";
import { cloudflareEnv } from "../app/modules/admin/context.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    const context = new RouterContextProvider();
    context.set(cloudflareEnv, env);
    if (import.meta.env.DEV && import.meta.env.MODE === previewMode &&
      new URL(request.url).hostname === "127.0.0.1") {
      context.set(cataloguePreview, env.DB);
    }
    return requestHandler(request, context);
  },
} satisfies ExportedHandler<Env>;
