import type { Route } from "./+types/dev-access";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { isRemoteDevRequest } from "../modules/runtime/environment.server";
import { grantPreviewAccess, hasPreviewAccess } from "../modules/runtime/preview-gate.server";
import { redirect } from "react-router";

export function headers() {
  return htmlSecurityHeaders();
}

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  if (!isRemoteDevRequest(env, url)) throw new Response(null, { status: 404 });
  if (await hasPreviewAccess(request, env)) throw redirect(safeNext(url.searchParams.get("next")));
  return { error: url.searchParams.get("error") === "1", next: safeNext(url.searchParams.get("next")) };
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env;
  const url = new URL(request.url);
  if (!isRemoteDevRequest(env, url)) throw new Response(null, { status: 404 });
  const form = await request.formData();
  const secret = String(form.get("secret") || "");
  const next = safeNext(String(form.get("next") || "/"));
  const cookie = await grantPreviewAccess(request, env, secret);
  if (!cookie) throw redirect(`/dev-access?error=1&next=${encodeURIComponent(next)}`);
  return redirect(next, { headers: { "Set-Cookie": cookie } });
}

export default function DevAccess({ loaderData }: Route.ComponentProps) {
  return (
    <main className="container-shell section-block">
      <h1>Достъп до DEV средата</h1>
      <p>Тази среда съдържа чернови от каталога и е защитена. Въведете кода за преглед.</p>
      {loaderData.error && <p>Невалиден код за достъп.</p>}
      <form method="post">
        <input type="hidden" name="next" value={loaderData.next} />
        <label>
          Код за преглед
          <input name="secret" type="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Продължи</button>
      </form>
    </main>
  );
}
