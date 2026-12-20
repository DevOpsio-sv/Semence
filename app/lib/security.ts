export const NOINDEX_ROBOTS_VALUE = "noindex, nofollow, noarchive";

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Robots-Tag": NOINDEX_ROBOTS_VALUE,
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "Pragma": "no-cache",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self \"https://services.speedy.bg\")",
};

export function withSecurityHeaders(init?: HeadersInit): Headers {
  const headers = new Headers(init);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return headers;
}

export function htmlSecurityHeaders(): HeadersInit {
  return { ...SECURITY_HEADERS };
}
