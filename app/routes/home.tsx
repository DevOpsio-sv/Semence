import { Link } from "react-router";
import { CategoryGrid, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { ProductCards } from "../components/CataloguePreview";
import { SeedSearch } from "../components/SeedSearch";
import { htmlSecurityHeaders } from "../lib/security";
import { cropCategories, vegetables } from "../lib/storefront";
import type { Route } from "./+types/home";
import { homeCatalogue, seasonalCatalogue } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { attachCardAvailability } from "../modules/commerce/catalog.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";
import { listPublishedCalendarTasks, listPublishedPosts } from "../modules/content/content.server";
import { actionLabel, type CalendarTask } from "../modules/content/calendar";
import "../styles/catalogue.css";

const MONTHS = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];

function sofiaMonth() {
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Sofia", month: "numeric" }).format(new Date()));
  return month >= 1 && month <= 12 ? month : 1;
}

export function meta() {
  return [
    { title: "Семенце — семена за градината" },
    { name: "description", content: "Семена за зеленчуци, подправки и цветя. Каталог, градински календар и планер за внимателна градина." },
    { tagName: "link", rel: "canonical", href: "https://semence.bg/" },
  ];
}

export function headers(): HeadersInit {
  return htmlSecurityHeaders();
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const db = context.get(cataloguePreview);
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env | undefined;
  const month = sofiaMonth();
  const options = env ? purchaseOptions(env, request) : { allowDraft: true, devUnknownStockPurchasable: false };
  const [catalogue, posts, tasks] = await Promise.all([
    db ? homeCatalogue(db, [vegetables.slug, ...cropCategories.map(({ slug }) => slug)], options) : Promise.resolve({ counts: {} as Record<string, number>, products: [] }),
    env?.DB ? listPublishedPosts(env.DB).catch(() => []) : Promise.resolve([]),
    env?.DB ? listPublishedCalendarTasks(env.DB).catch(() => []) : Promise.resolve([]),
  ]);
  const upcoming = [month, month === 12 ? 1 : month + 1, month === 11 ? 1 : month === 12 ? 2 : month + 2];
  const seasonalTasks = tasks.filter((task) => upcoming.includes(task.month));
  const seasonalSlugs = seasonalTasks.map((task) => task.category_slug).filter((slug): slug is string => Boolean(slug));
  let seasonalProducts = db
    ? await seasonalCatalogue(db, seasonalSlugs, catalogue.products.map((product) => product.id), options)
    : [];
  if (env?.DB) {
    catalogue.products = await attachCardAvailability(env.DB, catalogue.products, options);
    seasonalProducts = await attachCardAvailability(env.DB, seasonalProducts, options);
  }
  return { ...catalogue, posts, month, seasonal: seasonalTasks.filter((task) => task.month === month), seasonalProducts };
}

function seasonalRows(tasks: CalendarTask[]) {
  const rows = new Map<string, { crop_name: string; category_slug: string | null; actions: string[] }>();
  for (const task of tasks) {
    const row = rows.get(task.crop_slug) ?? { crop_name: task.crop_name, category_slug: task.category_slug, actions: [] };
    const label = actionLabel(task.action);
    if (!row.actions.includes(label)) row.actions.push(label);
    rows.set(task.crop_slug, row);
  }
  return Array.from(rows.values()).slice(0, 6);
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const seasonal = seasonalRows(loaderData.seasonal);
  return (
    <main className="home-page">
      <h1 className="sr-only">Семена за градината</h1>

      <section className="home-search" aria-label="Търсене на продукти">
        <div className="container-shell">
          <SeedSearch label="Търсене на продукти" />
        </div>
      </section>

      <section className="home-categories" aria-labelledby="crop-title">
        <div className="container-shell">
          <h2 id="crop-title" className="sr-only">Категории</h2>
          <CategoryGrid counts={loaderData.counts} compact />
        </div>
      </section>

      <section className="featured-section" aria-labelledby="shop-preview-title">
        <div className="container-shell">
          <SectionHeading id="shop-preview-title" title="Подбрани семена"
            action={<Link className="text-action" to="/shop">Виж всички</Link>} />
          {loaderData.products.length ? (
            <div className="shop-preview-products">
              <ProductCards products={loaderData.products} />
            </div>
          ) : (
            <StorefrontEmptyState title="Каталогът се подготвя">
              <p>Продуктите ще се появят тук, когато каталогът е готов за разглеждане.</p>
            </StorefrontEmptyState>
          )}
        </div>
      </section>

      <section className="seasonal-products" aria-labelledby="season-products-title">
        <div className="container-shell">
          <SectionHeading id="season-products-title" title={`Сезонни семена за ${MONTHS[loaderData.month - 1]}`}
            action={<Link className="text-action" to="/shop">Към магазина</Link>} />
          {loaderData.seasonalProducts.length ? (
            <ProductCards products={loaderData.seasonalProducts} />
          ) : (
            <p className="muted">Препоръките ще се появят заедно с каталога.</p>
          )}
        </div>
      </section>

      <section className="garden-banner" aria-labelledby="garden-banner-title">
        <div className="container-shell">
          <Link className="garden-banner-card" to="/shop">
            <img src="/semence-media/harvest-basket.webp" alt="" width={640} height={420} loading="lazy" />
            <span>
              <strong id="garden-banner-title">Семена за новия сезон</strong>
              <small>Зеленчуци, подправки и цветя от каталога</small>
            </span>
          </Link>
        </div>
      </section>

      <section className="garden-tools" aria-labelledby="tools-title">
        <div className="container-shell">
          <SectionHeading id="tools-title" title="Градина" />
          <div className="tools-grid">
            <article className="tool-panel">
              <h3>Градински календар</h3>
              {seasonal.length ? (
                <ul className="season-list">
                  {seasonal.map((row) => (
                    <li key={row.crop_name}>
                      {row.category_slug
                        ? <Link to={`/shop?category=${encodeURIComponent(row.category_slug)}`}>{row.crop_name}</Link>
                        : <span>{row.crop_name}</span>}
                      <span>{row.actions.join(" · ")}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Виж какво се прави в градината през {MONTHS[loaderData.month - 1]}.</p>
              )}
              <Link className="text-action" to={`/calendar?month=${loaderData.month}`}>Отвори календара</Link>
            </article>
            <article className="tool-panel">
              <h3>Градински планер</h3>
              <p>Изчисли площ, семена и ориентировъчен бюджет за лехите.</p>
              <Link className="text-action" to="/garden-planner">Отвори планера</Link>
            </article>
            <article className="tool-panel">
              <h3>Дневник</h3>
              {loaderData.posts.length ? (
                <ul className="journal-mini">
                  {loaderData.posts.slice(0, 3).map((post) => (
                    <li key={post.id}><Link to={`/journal/${post.slug}`}>{post.title}</Link></li>
                  ))}
                </ul>
              ) : (
                <p>Практични бележки за сеитба, грижа и реколта.</p>
              )}
              <Link className="text-action" to="/journal">Към дневника</Link>
            </article>
          </div>
        </div>
      </section>
    </main>
  );
}
