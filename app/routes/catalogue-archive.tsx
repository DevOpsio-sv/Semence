import type { Route } from "./+types/catalogue-archive";
import { CataloguePreview } from "../components/CataloguePreview";
import { htmlSecurityHeaders } from "../lib/security";
import { browseCatalogue, findArchive } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";

export function headers() {
  return htmlSecurityHeaders();
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const db = context.get(cataloguePreview);
  const url = new URL(request.url);
  const archive = db && await findArchive(db, url.pathname);
  if (!db || !archive || archive.product_id) throw new Response(null, { status: 404 });
  return { catalogue: await browseCatalogue(db, url.searchParams, archive), path: archive.path };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  const title = loaderData.catalogue.category?.name ?? loaderData.catalogue.brand?.name ?? "Всички семена";
  return [
    { title: `${title} — Семенце` },
    { name: "description", content: `Каталог на Семенце: ${title}. Разгледай семената и сравни опаковките.` },
    { tagName: "link", rel: "canonical", href: `https://semence.bg${loaderData.path}/` },
  ];
}

export default function Archive({ loaderData }: Route.ComponentProps) {
  return <CataloguePreview data={loaderData.catalogue} />;
}
