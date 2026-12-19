import { mediaPath } from "./public-data";

const allowed = /^\/(?:(?:[1-9]\d{0,9})|(?:il-[a-z0-9]+(?:-[a-z0-9]+)*))-[1-9]\d{0,3}\.(webp|avif)$/;
const maxBytes = 2 * 1024 * 1024;

export function catalogueMediaKey(pathname: string) {
  if (!pathname.startsWith(`${mediaPath}/`)) return null;
  const file = pathname.slice(mediaPath.length);
  if (!allowed.test(file)) return null;
  return file.slice(1);
}

export async function serveCatalogueMedia(request: Request, env: Env) {
  const url = new URL(request.url);
  const key = catalogueMediaKey(url.pathname);
  if (!key || !["GET", "HEAD"].includes(request.method)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (!env.MEDIA) {
    return new Response("Media unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const object = await env.MEDIA.get(key);
    if (!object) {
      return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (object.size > maxBytes) {
      return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const type = key.endsWith(".avif") ? "image/avif" : "image/webp";
    const headers = new Headers({
      "Content-Type": type,
      "Content-Length": String(object.size),
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      ETag: object.httpEtag,
    });
    if (request.method === "HEAD") return new Response(null, { status: 200, headers });
    return new Response(object.body, { status: 200, headers });
  } catch {
    return new Response("Media unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
