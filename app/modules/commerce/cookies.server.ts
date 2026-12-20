import { createCookie } from "react-router";

export function cartCookie(request: Request) {
  const url = new URL(request.url);
  return createCookie("semence_cart", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: url.protocol === "https:",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function favoritesCookie(request: Request) {
  const url = new URL(request.url);
  return createCookie("semence_favorites", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: url.protocol === "https:",
    maxAge: 60 * 60 * 24 * 180,
  });
}

export function checkoutCookie(request: Request) {
  const url = new URL(request.url);
  return createCookie("semence_checkout", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: url.protocol === "https:",
    maxAge: 60 * 60 * 2,
  });
}
