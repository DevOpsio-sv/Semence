import { Link } from "react-router";
import { HarvestHero } from "../components/HarvestHero";
import { Icon } from "../components/Icon";
import { SeedSearch } from "../components/SeedSearch";
import { CategoryGrid, JournalTopics, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { ProductCards } from "../components/CataloguePreview";
import { htmlSecurityHeaders } from "../lib/security";
import { cropCategories, shopUrl, vegetables } from "../lib/storefront";
import type { Route } from "./+types/home";
import { homeCatalogue } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { attachCardAvailability } from "../modules/commerce/catalog.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";
import { listPublishedPosts } from "../modules/content/content.server";
import "../styles/catalogue.css";

const discoveries = [
  { to: "/shop", icon: "sprout", title: "Каталог със семена", copy: "Разгледай всички продукти по култура" },
  { to: "/calendar", icon: "book", title: "Градински календар", copy: "Виж какво се прави този месец" },
  { to: "/garden-planner", icon: "plan", title: "Градински планер", copy: "Сметни площ, пътеки и бюджет" },
] as const;

const themes = [
  { to: shopUrl(vegetables.slug), image: "harvest-basket.webp", title: "Зеленчукова градина" },
  { to: shopUrl("podpravki"), image: "herb-pots.webp", title: "Подправки и билки" },
  { to: shopUrl("cvetya"), image: "flower-garden.webp", title: "Цветя за двора" },
];

export function meta() {
  return [
    { title: "Семенце — семена за градината" },
    { name: "description", content: "Подбрани семена за зеленчуци, подправки и цветя. Каталог, градински календар и планер за по-спокойна градина." },
    { tagName: "link", rel: "canonical", href: "https://semence.bg/" },
  ];
}

export function headers(): HeadersInit {
  return htmlSecurityHeaders();
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const db = context.get(cataloguePreview);
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env | undefined;
  const [reviewCount, catalogue, posts] = await Promise.all([
    db
      ? db.prepare(`SELECT count(*) AS total FROM catalogue_public_review r
      JOIN catalogue_products p ON p.id = r.product_id WHERE p.publication_status = 'draft'`).first<number>("total")
      : Promise.resolve(0),
    db ? homeCatalogue(db, cropCategories.map(({ slug }) => slug)) : Promise.resolve({ counts: {} as Record<string, number>, products: [] }),
    env?.DB ? listPublishedPosts(env.DB).catch(() => []) : Promise.resolve([]),
  ]);
  if (env?.DB) {
    catalogue.products = await attachCardAvailability(env.DB, catalogue.products, purchaseOptions(env, request));
  }
  return { reviewCount: reviewCount ?? 0, ...catalogue, posts };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const hasPosts = loaderData.posts.length > 0;
  return (
    <main>
      <HarvestHero />

      <section className="container-shell section-block home-categories" aria-labelledby="crop-title">
        <SectionHeading id="crop-title" title="Избери по култура" lead="Започни от това, което искаш да отгледаш." />
        <CategoryGrid counts={loaderData.counts} />
      </section>

      <nav className="discovery-strip" aria-label="Бързи пътища">
        <ul className="container-shell">
          {discoveries.map(({ to, icon, title, copy }) => (
            <li key={to}>
              <Link to={to}>
                <span className="discovery-icon"><Icon name={icon} /></span>
                <span><strong>{title}</strong><span>{copy}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="shop-preview" aria-labelledby="shop-preview-title">
        <div className="container-shell shop-preview-inner">
          <div>
            <SectionHeading id="shop-preview-title" title="Каталог със семена" lead="Подбрани сортове за градина, балкон и саксии." />
            <SeedSearch label="Търсене в каталога от началната страница" />
          </div>
          {loaderData.products.length ? (
            <div className="shop-preview-products">
              <ProductCards products={loaderData.products} />
              <Link className="text-action" to="/shop">Виж всички продукти в каталога <Icon name="arrow" /></Link>
            </div>
          ) : (
            <StorefrontEmptyState title="Каталогът се подготвя">
              <p>Продуктите ще се появят тук скоро.</p>
            </StorefrontEmptyState>
          )}
        </div>
      </section>

      <section className="container-shell section-block themes-section" aria-labelledby="themes-title">
        <SectionHeading id="themes-title" title="Популярни посоки" lead="Бърз старт според това, което искаш да отгледаш." />
        <ul className="theme-grid">
          {themes.map(({ to, image, title }) => (
            <li key={to}>
              <Link className="theme-link" to={to}>
                <img src={`/semence-media/${image}`} alt="" width={508} height={508} loading="lazy" />
                <span>{title}<Icon name="arrow" /></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="journal-section" aria-labelledby="home-journal-title">
        <div className="container-shell section-block">
          <div className="section-intro">
            <SectionHeading
              id="home-journal-title"
              title="Градински дневник"
              lead={hasPosts ? "Практични статии и сезонни напомняния за градината." : "Практични теми за градината. Публикуваните статии ще се показват тук."}
            />
            <Link className="text-action" to="/journal">Към дневника <Icon name="arrow" /></Link>
          </div>
          {hasPosts ? (
            <ul className="journal-grid">
              {loaderData.posts.slice(0, 3).map((post) => (
                <li key={post.id} className="journal-card">
                  <p className="eyebrow">{post.topic}</p>
                  <h2><Link to={`/journal/${post.slug}`}>{post.title}</Link></h2>
                  <p>{post.excerpt}</p>
                  <Link className="text-action" to={`/journal/${post.slug}`}>Прочети <Icon name="arrow" /></Link>
                </li>
              ))}
            </ul>
          ) : (
            <JournalTopics />
          )}
        </div>
      </section>
    </main>
  );
}
