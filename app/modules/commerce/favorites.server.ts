import { favoritesCookie } from "./cookies.server";

const MAX_FAVORITES = 40;
const idPattern = /^[\w:.-]{1,64}$/;

export async function readFavoriteIds(request: Request) {
  const raw = await favoritesCookie(request).parse(request.headers.get("Cookie"));
  if (typeof raw !== "string" || !raw) return [] as string[];
  return [...new Set(raw.split(",").map((value) => value.trim()).filter((value) => idPattern.test(value)))].slice(0, MAX_FAVORITES);
}

export async function serializeFavoriteIds(request: Request, ids: string[]) {
  const unique = [...new Set(ids.filter((value) => idPattern.test(value)))].slice(0, MAX_FAVORITES);
  return favoritesCookie(request).serialize(unique.join(","));
}

export function toggleFavoriteId(ids: string[], productId: string) {
  if (!idPattern.test(productId)) return ids;
  return ids.includes(productId) ? ids.filter((id) => id !== productId) : [productId, ...ids].slice(0, MAX_FAVORITES);
}

export function safeReturnPath(request: Request, fallback = "/favorites") {
  const referer = request.headers.get("Referer");
  if (!referer) return fallback;
  try {
    const url = new URL(referer);
    const current = new URL(request.url);
    if (url.origin !== current.origin) return fallback;
    return `${url.pathname}${url.search}` || fallback;
  } catch {
    return fallback;
  }
}
