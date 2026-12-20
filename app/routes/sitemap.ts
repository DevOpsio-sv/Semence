import { cloudflareEnv } from "../modules/admin/context.server";
import { indexingAllowed } from "../modules/runtime/environment.server";
import { withSecurityHeaders } from "../lib/security";

export async function loader({ request, context }: { request: Request; context: { get: (k: unknown) => Env } }) {
  const env = context.get(cloudflareEnv);
  const url = new URL(request.url);
  if (!indexingAllowed(env, url)) {
    return new Response("Not found", { status: 404, headers: withSecurityHeaders() });
  }
  const paths = ["/", "/shop", "/journal", "/calendar", "/garden-planner"];
  const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
    paths.map((path) => `<url><loc>https://semence.bg${path}</loc></url>`).join("")
  }</urlset>`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
