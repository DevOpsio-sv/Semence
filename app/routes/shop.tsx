import { Link } from "react-router";
import type { Route } from "./+types/shop";
import { Icon } from "../components/Icon";
import { SeedSearch } from "../components/SeedSearch";
import { CategoryGrid, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { htmlSecurityHeaders } from "../lib/security";
import { searchLimit, shopCategories, shopUrl } from "../lib/storefront";
import { CataloguePreview } from "../components/CataloguePreview";
import { browseCatalogue } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { attachCardAvailability } from "../modules/commerce/catalog.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";

export function meta({ loaderData }: Route.MetaArgs) {
  if (loaderData?.catalogue) {
    const { catalogue } = loaderData;
    const title = catalogue.category?.name ?? catalogue.brand?.name ?? "Всички семена";
    return [
      { title: `${title} — Каталог на Семенце` },
      { name: "description", content: `Разгледай ${title.toLocaleLowerCase("bg-BG")} в каталога на Семенце по категория, марка и цена.` },
      { tagName: "link", rel: "canonical", href: "https://semence.bg/shop" },
    ];
  }
  return [
    { title: "Всички семена — Семенце" },
    { name: "description", content: "Разгледай категориите семена. Каталогът на Семенце все още се подготвя." },
  ];
}

export function headers(): HeadersInit {
  return htmlSecurityHeaders();
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const { searchParams } = new URL(request.url);
  const db = context.get(cataloguePreview);
  if (db) {
    const env = context.get(cloudflareEnv);
    const options = env ? purchaseOptions(env, request) : { allowDraft: true, devUnknownStockPurchasable: false };
    const catalogue = await browseCatalogue(db, searchParams, undefined, options);
    if (env?.DB) {
      catalogue.products = await attachCardAvailability(env.DB, catalogue.products, options);
    }
    return { catalogue };
  }
  const requestedCategory = searchParams.get("category");
  const category = shopCategories.find(({ slug }) => slug === requestedCategory) ?? null;

  return {
    catalogue: null,
    query: (searchParams.get("q") ?? "").trim().slice(0, searchLimit),
    category,
    unknownCategory: Boolean(requestedCategory && !category),
  };
}

export default function Shop({ loaderData }: Route.ComponentProps) {
  if (loaderData.catalogue) return <CataloguePreview data={loaderData.catalogue} />;
  const { query, category, unknownCategory } = loaderData;

  return (
    <main>
      <div className="page-intro">
        <div className="container-shell">
          <h1>Всички семена</h1>
          <p>Зеленчуци, подправки и цветя.</p>
        </div>
      </div>
      <div className="container-shell section-block shop-content">
        <div className="shop-controls">
          <SeedSearch label="Търсене в каталога" query={query} category={category?.slug} />
          {(query || category || unknownCategory) && (
            <div className="filter-state">
              {query && <span>Търсене: „{query}“</span>}
              {category && <span>Категория: {category.label}</span>}
              {unknownCategory && <span>Категорията не е разпозната.</span>}
              <Link className="text-action" to={shopUrl()}>Изчисти филтрите <Icon name="close" /></Link>
            </div>
          )}
        </div>
        <StorefrontEmptyState title="Каталогът предстои">
          <p>{query || category
            ? "Няма резултати за този избор. Все още няма публикувани продукти."
            : "Все още няма публикувани продукти. Можеш да разгледаш категориите по-долу."}</p>
          <Link className="text-action" to="/journal">Разгледай градинския дневник <Icon name="arrow" /></Link>
        </StorefrontEmptyState>

        <section className="shop-categories" aria-labelledby="shop-crop-title">
          <SectionHeading id="shop-crop-title" title="Разгледай по култура" lead="Избери категория, за да стесниш търсенето." />
          <CategoryGrid category={category?.slug} query={query} />
        </section>
      </div>
    </main>
  );
}
