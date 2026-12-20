import { Link } from "react-router";
import { HarvestHero } from "../components/HarvestHero";
import { CategoryGrid, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { ProductCards } from "../components/CataloguePreview";
import { htmlSecurityHeaders } from "../lib/security";
import { cropCategories } from "../lib/storefront";
import type { Route } from "./+types/home";
import { homeCatalogue } from "../modules/catalogue/browse.server";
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
  const [catalogue, posts, tasks] = await Promise.all([
    db ? homeCatalogue(db, cropCategories.map(({ slug }) => slug)) : Promise.resolve({ counts: {} as Record<string, number>, products: [] }),
    env?.DB ? listPublishedPosts(env.DB).catch(() => []) : Promise.resolve([]),
    env?.DB ? listPublishedCalendarTasks(env.DB).catch(() => []) : Promise.resolve([]),
  ]);
  if (env?.DB) {
    catalogue.products = await attachCardAvailability(env.DB, catalogue.products, purchaseOptions(env, request));
  }
  const seasonal = tasks.filter((task) => task.month === month);
  return { ...catalogue, posts, month, seasonal };
}

function seasonalRows(tasks: CalendarTask[]) {
  const rows = new Map<string, { crop_name: string; category_slug: string | null; actions: string[] }>();
  for (const task of tasks) {
    const row = rows.get(task.crop_slug) ?? { crop_name: task.crop_name, category_slug: task.category_slug, actions: [] };
    const label = actionLabel(task.action);
    if (!row.actions.includes(label)) row.actions.push(label);
    rows.set(task.crop_slug, row);
  }
  return Array.from(rows.values()).slice(0, 8);
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const hasPosts = loaderData.posts.length > 0;
  const seasonal = seasonalRows(loaderData.seasonal);
  return (
    <main>
      <HarvestHero />

      <section className="container-shell section-block home-categories" aria-labelledby="crop-title">
        <SectionHeading id="crop-title" title="Семена по култура" lead="Изберете културата, с която искате да започнете." />
        <CategoryGrid counts={loaderData.counts} />
      </section>

      <section className="featured-section" aria-labelledby="shop-preview-title">
        <div className="container-shell section-block">
          <div className="section-heading">
            <h2 id="shop-preview-title">Подбрани семена</h2>
            <p>Актуални сортове от каталога, с цена, опаковка и наличност.</p>
          </div>
          {loaderData.products.length ? (
            <div className="shop-preview-products">
              <ProductCards products={loaderData.products} />
              <Link className="text-action" to="/shop">Виж всички продукти в каталога</Link>
            </div>
          ) : (
            <StorefrontEmptyState title="Каталогът се подготвя">
              <p>Продуктите ще се появят тук, когато каталогът е готов за разглеждане.</p>
            </StorefrontEmptyState>
          )}
        </div>
      </section>

      <section className="season-panel" aria-labelledby="season-title">
        <div className="container-shell section-block season-layout">
          <div className="season-copy">
            <p className="eyebrow">Сезонна работа</p>
            <h2 id="season-title">Какво се прави през {MONTHS[loaderData.month - 1]}</h2>
            {seasonal.length ? (
              <>
                <p>Списъкът следва публикувания градински календар. Сроковете са ориентировъчни за България.</p>
                <ul className="season-list">
                  {seasonal.map((row) => (
                    <li key={row.crop_name}>
                      <strong>{row.crop_name}</strong>
                      <span>{row.actions.join(" · ")}</span>
                      {row.category_slug ? <Link to={`/shop?category=${encodeURIComponent(row.category_slug)}`}>Виж семена</Link> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>За този месец няма публикувани календарни дейности. Отворете календара, за да прегледате останалите месеци.</p>
            )}
            <p className="action-row"><Link className="btn-secondary" to={`/calendar?month=${loaderData.month}`}>Градински календар</Link></p>
          </div>
          <img src="/semence-media/seedling.webp" alt="" width={1000} height={667} loading="lazy" />
        </div>
      </section>

      <section className="garden-tools" aria-labelledby="tools-title">
        <div className="container-shell section-block">
          <SectionHeading id="tools-title" title="Инструменти за градината" lead="Планирайте сезона и пространството с наличните градински инструменти." />
          <div className="tools-grid">
            <article className="tool-panel">
              <img src="/semence-media/garden-beds.webp" alt="" width={508} height={508} loading="lazy" />
              <h3>Градински календар</h3>
              <p>Прегледайте публикуваните дейности по месеци — сеитба, засаждане, грижа и беритба.</p>
              <Link className="text-action" to="/calendar">Отвори календара</Link>
            </article>
            <article className="tool-panel">
              <img src="/semence-media/potting.webp" alt="" width={508} height={508} loading="lazy" />
              <h3>Градински планер</h3>
              <p>Изчислете площ, пътеки и бюджет. Препоръки за растения се показват само при проверени данни.</p>
              <Link className="text-action" to="/garden-planner">Отвори планера</Link>
            </article>
          </div>
        </div>
      </section>

      {hasPosts ? (
        <section className="journal-section" aria-labelledby="home-journal-title">
          <div className="container-shell section-block">
            <div className="section-heading">
              <h2 id="home-journal-title">Градински дневник</h2>
              <p>Публикувани бележки за сеитба, грижи и сезонна работа.</p>
            </div>
            <ul className="journal-grid">
              {loaderData.posts.slice(0, 3).map((post) => (
                <li key={post.id} className="journal-card">
                  <p className="eyebrow">{post.topic}</p>
                  <h3><Link to={`/journal/${post.slug}`}>{post.title}</Link></h3>
                  <p>{post.excerpt}</p>
                  <Link className="text-action" to={`/journal/${post.slug}`}>Прочети</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </main>
  );
}
