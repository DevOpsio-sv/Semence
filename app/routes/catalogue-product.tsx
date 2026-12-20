import { Form, Link } from "react-router";
import type { Route } from "./+types/catalogue-product";
import { packText, priceText, ProductCards, productLink } from "../components/CataloguePreview";
import { ProductGallery } from "../components/ProductGallery";
import { Icon } from "../components/Icon";
import { htmlSecurityHeaders } from "../lib/security";
import { getProductPreview } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { variantsForProduct } from "../modules/commerce/catalog.server";
import { purchaseBlockReason } from "../modules/commerce/availability";

export function headers() {
  return htmlSecurityHeaders();
}

function description(name: string, pack: string | null, brands: string | null, price: string) {
  return `${name} — ${brands ? `${brands}, ` : ""}${pack ? `опаковка ${pack}, ` : ""}цена ${price}. Преглед в каталога на Семенце.`;
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [];
  const { product, duplicate, categories } = loaderData;
  const pack = packText(product.pack_unit, product.pack_milli);
  const price = priceText(product.price_minor);
  const path = productLink(product.path);
  const crumb = categories[0];
  const crumbs = [
    { name: "Начало", path: "/" }, { name: "Каталог", path: "/shop" },
    ...(crumb ? [{ name: crumb.name, path: productLink(crumb.path) }] : []),
    { name: product.name, path },
  ];
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Product", name: product.name, url: `https://semence.bg${path}`,
        description: description(product.name, pack, product.brand_names, price),
        ...(product.brand_names ? { brand: product.brand_names.split(" · ").map((name) => ({ "@type": "Brand", name })) } : {}),
      },
      { "@type": "BreadcrumbList", itemListElement: crumbs.map((item, index) => ({
        "@type": "ListItem", name: item.name, position: index + 1, item: `https://semence.bg${item.path}`,
      })) },
    ],
  };
  return [
    { title: `${product.name}${product.brand_names ? ` · ${product.brand_names}` : ""}${duplicate ? ` · ${price}` : ""} — Семенце` },
    { name: "description", content: description(product.name, pack, product.brand_names, price) },
    { tagName: "link", rel: "canonical", href: `https://semence.bg${path}` },
    { "script:ld+json": schema },
  ];
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const db = context.get(cataloguePreview);
  const data = db && await getProductPreview(db, new URL(request.url).pathname);
  if (!data) throw new Response(null, { status: 404 });
  const env = context.get(cloudflareEnv);
  const variants = env?.DB ? await variantsForProduct(env.DB, data.product.id) : [];
  return { ...data, variants, blocked: purchaseBlockReason(variants[0] ?? null) };
}

export default function CatalogueProduct({ loaderData }: Route.ComponentProps) {
  const { product, categories, gallery, related, variants, blocked } = loaderData;
  const selected = variants[0];
  const pack = packText(product.pack_unit, product.pack_milli);
  const path = productLink(product.path);
  const crumb = categories[0];
  const crumbs = [
    { name: "Начало", path: "/" }, { name: "Каталог", path: "/shop" },
    ...(crumb ? [{ name: crumb.name, path: productLink(crumb.path) }] : []),
    { name: product.name, path },
  ];
  const availableImages = gallery.filter((image) => image.sizes.length > 0);
  const hasPackaging = availableImages.some((image) => image.kind === "packaging");
  return (
    <main className="container-shell catalogue-detail">
      <nav className="catalogue-breadcrumbs" aria-label="Път до продукта">
        <ol>{crumbs.map(({ name, path }, index) => (
          <li key={path}>{index === crumbs.length - 1 ? <span aria-current="page">{name}</span> : <Link to={path}>{name}</Link>}</li>
        ))}</ol>
      </nav>
      <div className="catalogue-product-layout">
        <section aria-label="Снимки на продукта">
          <ProductGallery key={product.id} images={availableImages} />
          {!hasPackaging && (
            <p className="catalogue-media-note">Оригиналната опаковка не е налична в източника.</p>
          )}
        </section>
        <section className="catalogue-product-copy" aria-labelledby="product-title">
          <p className="eyebrow">Каталог</p>
          <h1 id="product-title">{product.name}</h1>
          <p className="catalogue-detail-price">{priceText(product.price_minor)}</p>
          <p>Цената е от каталога. Плащането се изчислява на сървъра.</p>
          <dl className="catalogue-specs">
            <div><dt>Опаковка</dt><dd>{pack ?? "Не е посочена"}</dd></div>
            <div><dt>Марка</dt><dd>{product.brand_names ?? "Не е посочена"}</dd></div>
            {selected && <div><dt>SKU</dt><dd>{selected.sku}{selected.sku_origin === "source" ? " · вътрешен код от източника" : ""}</dd></div>}
            {product.crop && <div><dt>Култура или група</dt><dd>{product.crop}</dd></div>}
            {categories.length > 0 && <div><dt>Категории</dt><dd>
              <ul className="catalogue-category-links">
                {categories.map((category) => (
                  <li key={category.path}><Link to={productLink(category.path)}>{category.name}</Link></li>
                ))}
              </ul>
            </dd></div>}
            <div><dt>Наличност</dt><dd>{
              !selected || !selected.stock_known ? "Не е потвърдена" : (selected.available_units ?? 0) > 0 ? `${selected.available_units} бр.` : "Изчерпан"
            }</dd></div>
          </dl>
          {variants.length > 1 && (
            <form method="get">
              <label>Вариант
                <select name="sku" defaultValue={selected?.sku}>
                  {variants.map((variant) => <option key={variant.sku} value={variant.sku}>{variant.label || variant.sku}</option>)}
                </select>
              </label>
            </form>
          )}
          {selected && !blocked ? (
            <Form method="post" action="/cart" className="add-to-cart">
              <input type="hidden" name="intent" value="add" />
              <input type="hidden" name="sku" value={selected.sku} />
              <label>Количество <input name="quantity" type="number" min={1} max={selected.available_units ?? 1} defaultValue={1} /></label>
              <button className="btn-primary" type="submit">Добави в количката</button>
            </Form>
          ) : (
            <p className="commerce-note">{blocked ?? "Продуктът не може да бъде поръчан."}</p>
          )}
          <Link className="text-action" to={crumb ? productLink(crumb.path) : "/shop"}>Разгледай още семена <Icon name="arrow" /></Link>
        </section>
      </div>
      {!!related.length && <section className="section-block" aria-labelledby="related-title">
        <h2 id="related-title">Още от тази градина</h2>
        <ProductCards products={related} />
      </section>}
    </main>
  );
}
