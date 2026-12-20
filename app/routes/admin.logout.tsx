import type { Route } from "./+types/admin.logout";
import { cloudflareEnv } from "../modules/admin/context.server";
import { destroySession, readSession } from "../modules/admin/auth.server";
import { timingSafeEqual } from "../modules/admin/password";
import { redirect } from "react-router";

export async function action({ request, context }: Route.ActionArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env;
  const session = await readSession(env.DB, request, env);
  const form = await request.formData();
  const token = form.get("_csrf");
  if (!session || typeof token !== "string" || !timingSafeEqual(token, session.csrf_token)) {
    return new Response("Invalid CSRF token", { status: 403 });
  }
  const cookie = await destroySession(env.DB, request, env);
  return redirect("/admin/login", { headers: { "Set-Cookie": cookie } });
}
export async function loader() { return redirect("/admin/login"); }
export default function Logout() { return null; }
