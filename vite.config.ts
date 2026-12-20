import { reactRouter } from "@react-router/dev/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { previewMode, previewState } from "./app/modules/catalogue/public-data.ts";
import { servePreviewMedia } from "./scripts/serve-preview-media.ts";

export default defineConfig(({ mode, command }) => {
  const preview = mode === previewMode && command === "serve";
  return {
    plugins: [
      ...(preview ? [servePreviewMedia()] : []),
      cloudflare({ viteEnvironment: { name: "ssr" }, persistState: preview ? { path: previewState } : true }),
      tailwindcss(),
      reactRouter(),
    ],
    resolve: { tsconfigPaths: true },
    server: { watch: { ignored: ["**/data/private/**", "**/.wrangler/**"] } },
  };
});
