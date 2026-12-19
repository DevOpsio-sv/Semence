import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import type { Plugin } from "vite";
import { mediaPath, previewState } from "../app/modules/catalogue/public-data.ts";

export function servePreviewMedia(): Plugin {
  return {
    name: "semence-local-catalogue-media",
    configureServer(server) {
      server.middlewares.use(`${mediaPath}/`, async (request, response) => {
        const path = request.url ?? "";
        response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Content-Type-Options", "nosniff");
        const local = request.socket.remoteAddress === "127.0.0.1" &&
          /^127\.0\.0\.1:\d+$/.test(request.headers.host ?? "");
        const allowed = /^\/(?:(?:[1-9]\d{0,9})|(?:il-[a-z0-9]+(?:-[a-z0-9]+)*))-[1-9]\d{0,3}\.(webp|avif)$/;
        if (!local || !allowed.test(path) || !["GET", "HEAD"].includes(request.method ?? "")) {
          response.writeHead(404).end();
          return;
        }
        const file = resolve(previewState, "media", path.slice(1));
        try {
          const info = await stat(file);
          if (!info.isFile()) {
            response.writeHead(404).end();
            return;
          }
          const type = extname(file) === ".avif" ? "image/avif" : "image/webp";
          response.writeHead(200, { "Content-Type": type, "Content-Length": info.size });
          if (request.method === "HEAD") response.end();
          else createReadStream(file).on("error", () => response.destroy()).pipe(response);
        } catch {
          response.writeHead(404).end();
        }
      });
    },
  };
}
