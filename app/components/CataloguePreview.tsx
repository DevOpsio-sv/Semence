import { useState } from "react";
import { Form, Link, useNavigation, useRouteLoaderData } from "react-router";
import type { browseCatalogue, CatalogueCard } from "../modules/catalogue/browse.server";
import { displayName } from "../modules/catalogue/media";
import { mediaPath } from "../modules/catalogue/public-data";
import type { MediaImage } from "../modules/catalogue/public-data";
import { Icon } from "./Icon";
import "../styles/catalogue.css";

type BrowseData = Awaited<ReturnType<typeof browseCatalogue>>;
const number = new Intl.NumberFormat("bg-BG");
const euro = new Intl.NumberFormat("bg-BG", { style: "currency", currency: "EUR" });
export const packLabels: Record<string, string> = { g: "г", kg: "кг", seed: "семена", piece: "бр." };

export function priceText(minor: number) {
  return euro.format(minor / 100);
}

export function packText(unit: string | null, milli: number | null) {
  return unit && milli !== null ? `${number.format(milli / 1000)} ${packLabels[unit]}` : null;
}

export function productLink(path: string) {
  return `${path}/`;
}

export function imageUrl(image: MediaImage, width: number, format: "webp" | "avif" = "webp") {
  const name = image.kind === "library" ? `il-${image.id}` : `${image.id}`;
  return `${mediaPath}/${name}-${width}.${format}`;
}

export function ProductPhoto({ image, eager = false, sizes, showLabel = true }: {
  image?: MediaImage; eager?: boolean; sizes: string; showLabel?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const largest = image?.sizes.at(-1);
  const srcSet = (format: "webp" | "avif") =>
    image?.sizes.map(({ width }) => `${imageUrl(image, width, format)} ${width}w`).join(", ");
  const treatment = !image || failed
    ? "catalogue-photo--empty"
    : image.kind === "packaging" ? "catalogue-photo--packaging" : "catalogue-photo--cultivar";
  return (
    <div className={`catalogue-photo ${treatment}`} data-role={image?.role ?? "fallback"}>
      {image && largest && !failed ? (
        <picture>
          {image.avif && <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />}
          <img src={imageUrl(image, largest.width)}
            srcSet={srcSet("webp")}
            sizes={sizes} width={largest.width} height={largest.height} alt={image.alt}
            loading={eager ? "eager" : "lazy"} decoding={eager ? "sync" : "async"}
            fetchPriority={eager ? "high" : undefined}
            onError={() => setFailed(true)} />
        </picture>
      ) : (
        <div className="catalogue-photo-fallback">
          <span><Icon name="sprout" /></span>
          <small>{image ? "Снимката предстои" : "Няма снимка"}</small>
        </div>
      )}
      {showLabel && image && !failed && image.role === "illustrative_crop" && image.label ? (
        <span className="catalogue-photo-label">{image.label}</span>
      ) : null}
    </div>
  );
}

export function ProductCards({ products }: { products: CatalogueCard[] }) {
  const root = useRouteLoaderData("root") as { favoriteIds?: string[] } | undefined;
  const favorites = new Set(root?.favoriteIds ?? []);
  return (
    <ul className="catalogue-grid">
      {products.map((product, index) => {
        const pack = packText(product.pack_unit, product.pack_milli);
        const saved = favorites.has(product.id);
        const name = displayName(product.name, product.pack_unit, product.pack_milli);
        const needsChoice = (product.variant_count ?? 1) > 1;
        const canAdd = Boolean(product.purchasable && product.sku && !needsChoice);
        return (
          <li key={product.id} className="catalogue-item">
            <Link className="catalogue-card" to={productLink(product.path)}>
              <ProductPhoto image={product.image} eager={index < 2}
                sizes="(max-width: 479px) 46vw, (max-width: 767px) 31vw, (max-width: 1023px) 30vw, (max-width: 1439px) 22vw, 240px" />
              <div className="catalogue-card-copy">
                {product.brand_names && <p className="catalogue-brand">{product.brand_names}</p>}
                <h3 title={product.name}>{name}</h3>
                {pack && <p className="catalogue-pack">{pack}</p>}
                <p className="catalogue-card-bottom">
                  <strong>{priceText(product.price_minor)}</strong>
                  {pack && <span>{pack}</span>}
                </p>
                {product.availability_label ? (
                  <p className="catalogue-card-stock">{product.availability_label}</p>
                ) : (
                  <p className="catalogue-card-stock">Наличността се уточнява</p>
                )}
              </div>
            </Link>
            <Form method="post" action="/favorites" className="catalogue-card-favorite">
              <input type="hidden" name="intent" value="toggle" />
              <input type="hidden" name="product_id" value={product.id} />
              <button className="favorite-toggle" type="submit" aria-pressed={saved}
                aria-label={saved ? `Премахни ${name} от любими` : `Добави ${name} в любими`}>
                <Icon name="heart" />
              </button>
            </Form>
            {canAdd ? (
              <Form method="post" action="/cart" className="catalogue-card-buy">
                <input type="hidden" name="intent" value="add" />
                <input type="hidden" name="sku" value={product.sku} />
                <input type="hidden" name="quantity" value="1" />
                <button className="card-cart-btn" type="submit" aria-label={`Добави ${name} в количката`}>
                  <Icon name="cart" />
                </button>
              </Form>
            ) : (
              <Link className="card-cart-btn catalogue-card-view" to={productLink(product.path)}
                aria-label={needsChoice ? `Избери вариант за ${name}` : `Виж ${name}`}>
                <Icon name={needsChoice ? "arrow" : "cart"} />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function filterValues(data: BrowseData) {
  return { q: data.query, category: data.category?.slug ?? "", brand: data.brand?.id.toString() ?? "",
    crop: data.crop, pack: data.pack, min: data.min, max: data.max, sort: data.sort === "newest" ? "" : data.sort };
}

function filterLink(data: BrowseData, changes: Record<string, string>) {
  const params = new URLSearchParams(Object.entries({ ...filterValues(data), ...changes }).filter(([, value]) => value));
  return params.size ? `/shop?${params}` : "/shop";
}

function Filters({ data }: { data: BrowseData }) {
  return (
    <Form className="catalogue-filters" method="get" action="/shop" key={filterLink(data, {})}>
      {data.query && <input type="hidden" name="q" value={data.query} />}
      <label>Категория
        <select name="category" defaultValue={data.category?.slug ?? ""}>
          <option value="">Всички категории</option>
          {data.categories.map((term) => <option key={term.slug} value={term.slug}>
            {term.parent_slug ? "↳ " : ""}{term.name} ({term.total})
          </option>)}
        </select>
      </label>
      <label>Култура или група
        <select name="crop" defaultValue={data.crop}>
          <option value="">Всички групи</option>
          {data.crops.map((crop) => <option key={crop}>{crop}</option>)}
        </select>
      </label>
      <label>Марка
        <select name="brand" defaultValue={data.brand?.id ?? ""}>
          <option value="">Всички марки</option>
          {data.brands.map(({ id, name, total }) => <option key={id} value={id}>{name} ({total})</option>)}
        </select>
      </label>
      <label>Вид опаковка
        <select name="pack" defaultValue={data.pack}>
          <option value="">Всички опаковки</option>
          {Object.entries(packLabels).map(([unit, label]) => <option key={unit} value={unit}>{label}</option>)}
        </select>
      </label>
      <fieldset className="catalogue-price-range">
        <legend>Цена, EUR</legend>
        <label>От<input name="min" inputMode="decimal" maxLength={20} defaultValue={data.min} /></label>
        <label>До<input name="max" inputMode="decimal" maxLength={20} defaultValue={data.max} /></label>
      </fieldset>
      <button className="btn-primary" type="submit">Приложи филтрите</button>
    </Form>
  );
}

function SortToolbar({ data }: { data: BrowseData }) {
  const hidden = Object.entries(filterValues(data)).filter(([key, value]) => key !== "sort" && value);
  return (
    <Form className="catalogue-sort" method="get" action="/shop">
      {hidden.map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
      <label htmlFor="catalogue-sort-select">Подреждане</label>
      <select id="catalogue-sort-select" name="sort" defaultValue={data.sort}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        <option value="newest">По подразбиране</option>
        <option value="name">Име</option>
        <option value="price-up">Цена: от ниска</option>
        <option value="price-down">Цена: от висока</option>
      </select>
      <button className="catalogue-sort-submit" type="submit">Приложи</button>
    </Form>
  );
}

export function CataloguePreview({ data }: { data: BrowseData }) {
  const pending = useNavigation().state !== "idle";
  const heading = data.category?.name ?? data.brand?.name ?? "Всички семена";
  const hasActiveChoice = Object.values(filterValues(data)).some(Boolean) || data.unknownCategory;
  return (
    <main>
      <div className="page-intro catalogue-intro">
        <div className="container-shell">
          <h1>{heading}</h1>
        </div>
      </div>
      <div className="container-shell catalogue-content">
        <nav className="catalogue-categories" aria-label="Категории в каталога">
          <Link to={filterLink(data, { category: "" })} aria-current={!data.category ? "page" : undefined}>Всички</Link>
          {data.categories.filter(({ parent_slug }) => !parent_slug).map((term) => (
            <Link key={term.slug} to={filterLink(data, { category: term.slug })}
              aria-current={data.category?.slug === term.slug ? "page" : undefined}>
              {term.name} <span>{term.total}</span>
            </Link>
          ))}
        </nav>
        <div className="catalogue-layout">
          <aside className="catalogue-sidebar" aria-labelledby="catalogue-filter-title">
            <h2 id="catalogue-filter-title">Филтри</h2>
            <Filters data={data} />
          </aside>
          <section aria-labelledby="catalogue-results-title" aria-busy={pending}>
            <Form role="search" aria-label="Търсене в каталога" className="seed-search" method="get" action="/shop">
              {Object.entries(filterValues(data)).filter(([key, value]) => key !== "q" && value).map(([key, value]) =>
                <input key={key} type="hidden" name={key} value={value} />)}
              <input key={data.query} type="search" name="q" defaultValue={data.query}
                aria-label="Търси семена" maxLength={120} placeholder="Търси по име, култура или марка…" />
              <button type="submit" aria-label="Търси"><Icon name="search" /></button>
            </Form>
            <details className="catalogue-mobile-filters">
              <summary>Филтри</summary>
              <Filters data={data} />
            </details>
            <div className="catalogue-results-bar">
              <h2 id="catalogue-results-title">{number.format(data.count)} {data.count === 1 ? "продукт" : "продукта"}</h2>
              <div className="catalogue-toolbar-actions">
                {hasActiveChoice ? <Link className="catalogue-clear" to="/shop">Изчисти филтрите</Link> : null}
                <SortToolbar data={data} />
              </div>
            </div>
            <p role="status" className="sr-only">{pending ? "Зареждане на каталога…" : `Намерени продукти: ${data.count}.`}</p>
            {data.badPrice && <p className="catalogue-empty">Въведи валиден ценови диапазон, например от 1,20 до 3,00 EUR.</p>}
            {data.unknownCategory && <p className="catalogue-empty">Категорията не е разпозната. Показваме всички налични категории.</p>}
            {data.products.length ? <ProductCards products={data.products} /> : (
              <div className="catalogue-empty">
                <h3>Няма съвпадения</h3>
                <p>Опитай с друга дума или изчисти избраните филтри.</p>
                <Link className="text-action" to="/shop">Към всички семена <Icon name="arrow" /></Link>
              </div>
            )}
            {data.pages > 1 && <nav className="catalogue-pages" aria-label="Страници на каталога">
              {data.page > 1 && <Link rel="prev" to={filterLink(data, { page: String(data.page - 1) })}>Назад</Link>}
              <ol>
                {Array.from({ length: data.pages }, (_, index) => index + 1)
                  .filter((page) => page === 1 || page === data.pages || Math.abs(page - data.page) <= 1)
                  .map((page, index, shown) => (
                    <li key={page}>
                      {index > 0 && page - shown[index - 1] > 1 && <span aria-hidden="true">…</span>}
                      {page === data.page
                        ? <span aria-current="page">{page}</span>
                        : <Link to={filterLink(data, { page: String(page) })} aria-label={`Страница ${page}`}>{page}</Link>}
                    </li>
                  ))}
              </ol>
              <span className="sr-only">Страница {data.page} от {data.pages}</span>
              {data.page < data.pages && <Link rel="next" to={filterLink(data, { page: String(data.page + 1) })}>Напред</Link>}
            </nav>}
          </section>
        </div>
      </div>
    </main>
  );
}
