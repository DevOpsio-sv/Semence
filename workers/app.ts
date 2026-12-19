import { createRequestHandler, RouterContextProvider } from "react-router";
import { cataloguePreview } from "../app/modules/catalogue/preview-context.server";
import { serveCatalogueMedia } from "../app/modules/catalogue/media-route.server";
import { mediaPath } from "../app/modules/catalogue/public-data";
import { cloudflareEnv } from "../app/modules/admin/context.server";
import {
  cataloguePreviewEnabled,
  isPublicDevPath,
  previewGateRequired,
} from "../app/modules/runtime/environment.server";
import { hasPreviewAccess, previewDeniedResponse } from "../app/modules/runtime/preview-gate.server";

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (previewGateRequired(env, url) && !isPublicDevPath(url.pathname)) {
      if (!(await hasPreviewAccess(request, env))) return previewDeniedResponse(request);
    }
    if (url.pathname.startsWith(`${mediaPath}/`)) {
      return serveCatalogueMedia(request, env);
    }
    const context = new RouterContextProvider();
    context.set(cloudflareEnv, env);
    if (cataloguePreviewEnabled(env, url, { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE })) {
      context.set(cataloguePreview, env.DB);
    }
    return requestHandler(request, context);
  },
} satisfies ExportedHandler<Env>;
