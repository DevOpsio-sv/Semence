import { withSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { indexingAllowed } from "../modules/runtime/environment.server";

export function loader({ request, context }: { request: Request; context: { get: (k: unknown) => Env } }) {
  const env = context.get(cloudflareEnv);
  const allow = indexingAllowed(env, new URL(request.url));
  const body = allow
    ? ["User-agent: *", "Allow: /", "Sitemap: https://semence.bg/sitemap.xml", ""].join("\n")
    : ["User-agent: *", "Disallow: /", ""].join("\n");
  return new Response(body, {
    status: 200,
    headers: withSecurityHeaders({
      "Content-Type": "text/plain; charset=utf-8",
    }),
  });
}
