import { createCookie } from "react-router";
import { PREVIEW_COOKIE } from "./environment.server";

function bytes(value: string) {
  return new TextEncoder().encode(value);
}

function hex(buffer: ArrayBuffer | Uint8Array) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(value)));
}

function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}

export function previewSecret(env: Env) {
  const secret = env.DEV_PREVIEW_SECRET;
  if (!secret || secret.length < 32) throw new Error("DEV_PREVIEW_SECRET is missing or too short.");
  return secret;
}

function previewCookie(secure: boolean) {
  return createCookie(PREVIEW_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 60 * 60 * 12,
  });
}

export async function previewAccessToken(env: Env) {
  return hmac(previewSecret(env), "semence-dev-preview");
}

export async function hasPreviewAccess(request: Request, env: Env) {
  try {
    const expected = await previewAccessToken(env);
    const cookie = previewCookie(new URL(request.url).protocol === "https:");
    const value = await cookie.parse(request.headers.get("Cookie"));
    return typeof value === "string" && timingSafeEqual(value, expected);
  } catch {
    return false;
  }
}

export async function grantPreviewAccess(request: Request, env: Env, provided: string) {
  const secret = previewSecret(env);
  if (!timingSafeEqual(provided, secret)) return null;
  const cookie = previewCookie(new URL(request.url).protocol === "https:");
  return cookie.serialize(await previewAccessToken(env));
}

export function previewDeniedResponse(request: Request) {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/__p02b-media/")) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const next = `${url.pathname}${url.search}`;
  return Response.redirect(new URL(`/dev-access?next=${encodeURIComponent(next)}`, url.origin), 302);
}
