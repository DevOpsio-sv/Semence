import { withSecurityHeaders } from "../lib/security";

export function loader() {
  const body = ["User-agent: *", "Disallow: /", ""].join("\n");
  return new Response(body, {
    status: 200,
    headers: withSecurityHeaders({
      "Content-Type": "text/plain; charset=utf-8",
    }),
  });
}
