import { Link } from "react-router";
import { CategoryGrid, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { ProductCards } from "../components/CataloguePreview";
import { Icon } from "../components/Icon";
import { htmlSecurityHeaders } from "../lib/security";
import { cropCategories, shopUrl, vegetables } from "../lib/storefront";
import type { Route } from "./+types/home";
import { browseCatalogue, homeCatalogue } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { attachCardAvailability } from "../modules/commerce/catalog.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";
import { listPublishedCalendarTasks, listPublishedPosts } from "../modules/content/content.server";
import { actionLabel, type CalendarTask } from "../modules/content/calendar";
import "../styles/catalogue.css";

const MONTHS_IN = ["януари", "февруари", "март", "април", "май", "юни", "юли", "август", "септември", "октомври", "ноември", "декември"];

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
  const vegetableParams = new URLSearchParams({ category: vegetables.slug });
  const [catalogue, posts, tasks, vegetableBrowse] = await Promise.all([
    db ? homeCatalogue(db, [vegetables.slug, ...cropCategories.map(({ slug }) => slug)], options) : Promise.resolve({ counts: {} as Record<string, number>, products: [] }),
    env?.DB ? listPublishedPosts(env.DB).catch(() => []) : Promise.resolve([]),
    env?.DB ? listPublishedCalendarTasks(env.DB).catch(() => []) : Promise.resolve([]),
    db ? browseCatalogue(db, vegetableParams, undefined, options) : Promise.resolve(null),
  ]);
  let vegetableProducts = vegetableBrowse?.products.slice(0, 4) ?? [];
  if (env?.DB) {
    catalogue.products = await attachCardAvailability(env.DB, catalogue.products, options);
    vegetableProducts = await attachCardAvailability(env.DB, vegetableProducts, options);
  }
  const monthTasks = tasks.filter((task) => task.month === month);
  return {
    ...catalogue,
    posts,
    month,
    monthTasks,
    vegetableProducts,
  };
}

function sowingCrops(tasks: CalendarTask[]) {
  const names: string[] = [];
  for (const task of tasks) {
    if (task.action !== "seedlings" && task.action !== "sow_outdoor") continue;
    if (!names.includes(task.crop_name)) names.push(task.crop_name);
  }
  return names.slice(0, 4);
}

function monthActions(tasks: CalendarTask[]) {
  const labels: string[] = [];
  for (const task of tasks) {
    const label = actionLabel(task.action);
    if (!labels.includes(label)) labels.push(label);
  }
  return labels;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const monthIn = MONTHS_IN[loaderData.month - 1];
  const sowCrops = sowingCrops(loaderData.monthTasks);
  const actions = monthActions(loaderData.monthTasks);
  const featuredIds = new Set(loaderData.products.map((product) => product.id));
  const moreVegetables = loaderData.vegetableProducts.filter((product) => !featuredIds.has(product.id)).slice(0, 4);

  return (
    <main className="home-page">
      <h1 className="sr-only">Семена за градината</h1>

      <section className="home-promo" aria-labelledby="promo-title">
        <div className="container-shell">
          <div className="promo-banner">
            <div className="promo-copy">
              <p className="promo-kicker">Семена за пролет и лято</p>
              <h2 id="promo-title">Отгледайте своята градина.</h2>
              <p className="promo-lead">Качествени семена за зеленчуци, ароматни подправки и красиви цветя.</p>
              <Link className="btn-primary promo-cta" to="/shop">Разгледай семената</Link>
            </div>
            <picture className="promo-media">
              <source media="(max-width: 767px)" srcSet="/semence-media/harvest-basket.webp" />
              <source media="(max-width: 1179px)" srcSet="/semence-media/hero-harvest-medium.webp" />
              <img src="/semence-media/hero-harvest.webp" alt="Плетена кошница с домати, краставици и градински зеленчуци"
                width={1800} height={773} fetchPriority="high" />
            </picture>
          </div>
        </div>
      </section>

      <section className="home-benefits" aria-label="Предимства">
        <div className="container-shell benefits-row">
          <p><Icon name="leaf" /><span>Подбрани семена за зеленчуци, подправки и цветя</span></p>
          <p><Icon name="shield" /><span>Снимки на сортовете в каталога</span></p>
          <p><Icon name="truck" /><span>Доставка със Speedy</span></p>
          <p><Icon name="calendar" /><span>Календар и планер за градината</span></p>
        </div>
      </section>

      <section className="home-categories" aria-labelledby="crop-title">
        <div className="container-shell">
          <SectionHeading id="crop-title" title="По категории"
            action={<Link className="text-action" to="/shop">Виж всички</Link>} />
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

      <section className="seasonal-panel" aria-labelledby="season-title">
        <div className="container-shell">
          <article className="season-card">
            <img src="/semence-media/herb-pots.webp" alt="" width={640} height={420} loading="lazy" />
            <div>
              <p className="promo-kicker">Сезонни препоръки</p>
              <h2 id="season-title">
                {sowCrops.length
                  ? `Какво да сеете през ${monthIn}?`
                  : `Какво се прави в градината през ${monthIn}?`}
              </h2>
              <p>
                {sowCrops.length
                  ? `Според градинския календар през ${monthIn} се сеят: ${sowCrops.join(", ")}.`
                  : actions.length
                    ? `През ${monthIn} календарът отбелязва: ${actions.join(", ").toLocaleLowerCase("bg-BG")}.`
                    : `Отворете градинския календар за задачите през ${monthIn}.`}
              </p>
              <Link className="text-action" to={`/calendar?month=${loaderData.month}`}>Виж препоръките</Link>
            </div>
          </article>
        </div>
      </section>

      {moreVegetables.length ? (
        <section className="featured-section" aria-labelledby="veg-title">
          <div className="container-shell">
            <SectionHeading id="veg-title" title="Зеленчукови семена"
              action={<Link className="text-action" to={shopUrl(vegetables.slug)}>Виж всички</Link>} />
            <ProductCards products={moreVegetables} />
          </div>
        </section>
      ) : null}

      <section className="garden-tools" aria-labelledby="tools-title">
        <div className="container-shell">
          <h2 id="tools-title" className="sr-only">Градински инструменти</h2>
          <div className="tools-grid">
            <Link className="tool-card" to={`/calendar?month=${loaderData.month}`}>
              <span className="tool-icon"><Icon name="calendar" /></span>
              <span>
                <strong>Градински календар</strong>
                <small>Какво да сеете този месец</small>
              </span>
              <Icon name="chevron" />
            </Link>
            <Link className="tool-card" to="/garden-planner">
              <span className="tool-icon"><Icon name="plan" /></span>
              <span>
                <strong>Градински планер</strong>
                <small>Планирайте градината си лесно</small>
              </span>
              <Icon name="chevron" />
            </Link>
          </div>
        </div>
      </section>

      <section className="home-journal" aria-labelledby="journal-title">
        <div className="container-shell">
          <SectionHeading id="journal-title" title="Статии от градината"
            action={<Link className="text-action" to="/journal">Виж всички</Link>} />
          {loaderData.posts.length ? (
            <ul className="journal-cards">
              {loaderData.posts.slice(0, 3).map((post, index) => (
                <li key={post.id}>
                  <Link className="journal-tile" to={`/journal/${post.slug}`}>
                    <img src={`/semence-media/${index === 0 ? "seedling.webp" : index === 1 ? "garden-beds.webp" : "herb-pots.webp"}`}
                      alt="" width={640} height={420} loading="lazy" />
                    <span>
                      <strong>{post.title}</strong>
                      <small>{post.excerpt}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <article className="journal-empty">
              <img src="/semence-media/seedling.webp" alt="" width={640} height={420} loading="lazy" />
              <div>
                <h3>Дневник на градината</h3>
                <p>Бележки за сеитба, грижа и реколта.</p>
                <Link className="text-action" to="/journal">Към дневника</Link>
              </div>
            </article>
          )}
        </div>
      </section>
    </main>
  );
}
