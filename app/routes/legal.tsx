import type { Route } from "./+types/legal";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";

const titles: Record<string, string> = {
  contact: "Контакт",
  "delivery-payment": "Доставка и плащане",
  terms: "Общи условия",
  privacy: "Поверителност",
  cookies: "Бисквитки",
  returns: "Връщане и рекламации",
  merchant: "Данни за търговеца",
};

export function headers() { return htmlSecurityHeaders(); }
export function meta({ loaderData }: Route.MetaArgs) {
  return [{ title: `${loaderData?.page.title ?? "Информация"} — Семенце` }];
}

export async function loader({ params, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const slug = params.slug;
  if (!titles[slug]) throw new Response(null, { status: 404 });
  const page = env?.DB
    ? await env.DB.prepare("SELECT slug, title, body, publication_status, approval_status FROM legal_pages WHERE slug = ?").bind(slug).first<{
      slug: string; title: string; body: string; publication_status: string; approval_status: string;
    }>()
    : null;
  return {
    page: page ?? { slug, title: titles[slug], body: "Съдържанието очаква одобрение.", publication_status: "draft", approval_status: "needs_legal_approval" },
  };
}

export default function LegalPage({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  return (
    <main className="container-shell section-block">
      <h1>{page.title}</h1>
      {page.approval_status !== "approved" && (
        <p className="commerce-note" role="status">Този текст изисква одобрение от търговеца или правен преглед и не е окончателен документ.</p>
      )}
      <p>{page.body}</p>
    </main>
  );
}
