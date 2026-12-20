import { searchLimit } from "../../lib/storefront";
import { decimalUnits, legacyPath } from "./values";
import { searchKey } from "./public-data";
import type { MediaImage } from "./public-data";

export type CatalogueProduct = {
  id: string; name: string; crop: string | null; path: string; price_minor: number;
  pack_unit: string | null; pack_milli: number | null; brand_names: string | null;
};
export type CatalogueCard = CatalogueProduct & {
  image?: MediaImage;
  sku?: string;
  availability_label?: string;
  purchasable?: boolean;
  variant_count?: number;
};
type Category = { slug: string; name: string; parent_slug: string | null; path: string; total: number };
type Brand = { id: number; name: string; total: number };
type Archive = { path: string; product_id: string | null; category_slug: string | null; brand_id: number | null };

const pageSize = 12;
type CatalogueQueryOptions = { allowDraft?: boolean };

function statusList(allowDraft = true) {
  return allowDraft ? "('draft', 'published')" : "('published')";
}

const sorts = {
  newest: "r.source_product_id DESC",
  name: "r.search_key ASC, r.source_product_id DESC",
  "price-up": "r.price_minor ASC, r.source_product_id DESC",
  "price-down": "r.price_minor DESC, r.source_product_id DESC",
};
const listing = `
  SELECT p.id, p.name, p.crop, url.path, r.price_minor, r.pack_unit, r.pack_milli,
    (SELECT group_concat(name, ' · ') FROM (
      SELECT b.name FROM catalogue_public_product_brands pb JOIN catalogue_public_brands b ON b.id = pb.brand_id
      WHERE pb.product_id = p.id ORDER BY b.id
    )) AS brand_names
  FROM catalogue_public_review r JOIN catalogue_products p ON p.id = r.product_id
  JOIN catalogue_public_paths url ON url.product_id = p.id
`;
const categoryTree = `WITH RECURSIVE tree(root, slug) AS (
    SELECT slug, slug FROM catalogue_categories
    UNION ALL SELECT tree.root, c.slug FROM tree JOIN catalogue_categories c ON c.parent_slug = tree.slug
  )`;

export function findArchive(db: D1Database, pathname: string) {
  const requestPath = pathname.endsWith("/_.data") ? pathname.slice(0, -6)
    : pathname.endsWith(".data") ? pathname.slice(0, -5) : pathname;
  const path = legacyPath(requestPath);
  return db.prepare("SELECT * FROM catalogue_public_paths WHERE path = ?").bind(path ?? "").first<Archive>();
}

const packagingAlt: Record<string, string> = {
  packaging_front: "лице на оригиналната опаковка",
  packaging_back: "гръб на оригиналната опаковка",
  packaging_gallery: "допълнителна снимка на оригиналната опаковка",
};

async function imagesFor(db: D1Database, ids: string[], primaryOnly: boolean) {
  if (!ids.length) return new Map<string, MediaImage[]>();
  const { results } = await db.prepare(`
    SELECT i.product_id, i.image_id, i.media_role, p.name AS product_name, d.format, d.width, d.height
    FROM catalogue_public_images i
    JOIN catalogue_products p ON p.id = i.product_id
    LEFT JOIN catalogue_public_derivatives d ON d.image_id = i.image_id
    WHERE i.product_id IN (${ids.map(() => "?").join(",")}) ${primaryOnly ? "AND i.position = 0" : ""}
    ORDER BY i.product_id, i.position, d.format, d.width
  `).bind(...ids).all<{ product_id: string; image_id: number; media_role: string; product_name: string; format: string | null; width: number | null; height: number | null }>();
  const images = new Map<string, MediaImage[]>();
  for (const row of results) {
    const gallery = images.get(row.product_id) ?? [];
    let image = gallery.at(-1);
    if (!image || image.id !== row.image_id) {
      const role = row.media_role as MediaImage["role"];
      image = {
        kind: "packaging", id: row.image_id, role,
        alt: `${row.product_name} — ${packagingAlt[role] ?? "оригинална опаковка"}`,
        label: null, avif: false, sizes: [],
      };
      gallery.push(image);
    }
    if (row.format === "avif") image.avif = true;
    if (row.format === "webp" && row.width && row.height) image.sizes.push({ width: row.width, height: row.height });
    images.set(row.product_id, gallery);
  }
  return images;
}

async function libraryFor(db: D1Database, ids: string[]) {
  if (!ids.length) return new Map<string, MediaImage[]>();
  const { results } = await db.prepare(`
    SELECT m.product_id, m.media_role, l.asset_key, l.alt_text, l.label, d.format, d.width, d.height
    FROM catalogue_public_product_media_map m
    JOIN catalogue_public_media_library l ON l.asset_key = m.asset_key
    LEFT JOIN catalogue_public_media_library_derivatives d ON d.asset_key = l.asset_key
    WHERE m.product_id IN (${ids.map(() => "?").join(",")})
      AND m.media_role = 'verified_cultivar'
      AND l.review_status IN ('merchant_confirmed', 'local_preview_cleared')
    ORDER BY m.product_id,
      CASE m.media_role WHEN 'verified_cultivar' THEN 0 ELSE 1 END,
      m.asset_key, d.format, d.width
  `).bind(...ids).all<{ product_id: string; media_role: string; asset_key: string; alt_text: string; label: string | null; format: string | null; width: number | null; height: number | null }>();
  const images = new Map<string, MediaImage[]>();
  for (const row of results) {
    const gallery = images.get(row.product_id) ?? [];
    let image = gallery.at(-1);
    if (!image || image.id !== row.asset_key) {
      image = {
        kind: "library", id: row.asset_key, role: row.media_role as MediaImage["role"],
        alt: row.alt_text, label: row.label, avif: false, sizes: [],
      };
      gallery.push(image);
    }
    if (row.format === "avif") image.avif = true;
    if (row.format === "webp" && row.width && row.height) image.sizes.push({ width: row.width, height: row.height });
    images.set(row.product_id, gallery);
  }
  return images;
}

async function cards(db: D1Database, products: CatalogueProduct[]): Promise<CatalogueCard[]> {
  const ids = products.map(({ id }) => id);
  const library = await libraryFor(db, ids);
  return products.map((product) => ({
    ...product,
    image: library.get(product.id)?.[0],
  }));
}

export async function browseCatalogue(db: D1Database, params: URLSearchParams, archive?: Archive, options: CatalogueQueryOptions = {}) {
  const statuses = statusList(options.allowDraft !== false);
  const [categoryRows, brandRows, cropRows] = await db.batch<Category | Brand | { crop: string }>([
    db.prepare(`${categoryTree}
      SELECT c.slug, c.name, c.parent_slug, url.path,
        (SELECT count(DISTINCT pc.product_id)
         FROM tree t JOIN catalogue_product_categories pc ON pc.category_slug = t.slug
         JOIN catalogue_public_review r ON r.product_id = pc.product_id
         JOIN catalogue_products p ON p.id = r.product_id
         WHERE t.root = c.slug AND p.publication_status IN ${statuses}) AS total
      FROM catalogue_categories c JOIN catalogue_public_paths url ON url.category_slug = c.slug
      ORDER BY c.parent_slug IS NOT NULL, c.name
    `),
    db.prepare(`
      SELECT b.id, b.name, (SELECT count(*) FROM catalogue_public_product_brands pb JOIN catalogue_products p ON p.id = pb.product_id
        WHERE pb.brand_id = b.id AND p.publication_status IN ${statuses}) AS total
      FROM catalogue_public_brands b ORDER BY b.name
    `),
    db.prepare(`SELECT DISTINCT p.crop FROM catalogue_products p JOIN catalogue_public_review r ON r.product_id = p.id
      WHERE p.crop IS NOT NULL AND p.publication_status IN ${statuses} ORDER BY p.crop`),
  ]);
  const categories = categoryRows.results as Category[];
  const brands = brandRows.results as Brand[];
  const crops = (cropRows.results as { crop: string }[]).map(({ crop }) => crop);
  const query = (params.get("q") ?? "").trim().slice(0, searchLimit);
  const requestedCategory = archive?.category_slug ?? params.get("category");
  const category = categories.find(({ slug }) => slug === requestedCategory) ?? null;
  const brand = brands.find(({ id }) => String(id) === (archive?.brand_id?.toString() ?? params.get("brand"))) ?? null;
  const crop = crops.find((name) => name === params.get("crop")) ?? "";
  const pack = ["g", "kg", "seed", "piece"].find((unit) => unit === params.get("pack")) ?? "";
  const min = (params.get("min") ?? "").trim().slice(0, 20);
  const max = (params.get("max") ?? "").trim().slice(0, 20);
  const minPrice = decimalUnits(min.replace(",", "."), 2);
  const maxPrice = decimalUnits(max.replace(",", "."), 2);
  const badPrice = Boolean((min && minPrice === undefined) || (max && maxPrice === undefined) ||
    (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice));
  const selectedSort = params.get("sort") ?? "";
  const sort = Object.keys(sorts).find((key) => key === selectedSort) as keyof typeof sorts | undefined ?? "newest";
  const predicates = [`p.publication_status IN ${statuses}`];
  const bindings: (string | number)[] = [];
  function filter(sql: string, value: string | number) {
    predicates.push(sql);
    bindings.push(value);
  }
  for (const word of searchKey(query).split(" ").filter(Boolean).slice(0, 12)) filter("instr(r.search_key, ?) > 0", word);
  if (category) filter("EXISTS (SELECT 1 FROM catalogue_product_categories pc JOIN tree t ON t.slug = pc.category_slug WHERE pc.product_id = p.id AND t.root = ?)", category.slug);
  if (brand) filter("EXISTS (SELECT 1 FROM catalogue_public_product_brands pb WHERE pb.product_id = p.id AND pb.brand_id = ?)", brand.id);
  if (crop) filter("p.crop = ?", crop);
  if (pack) filter("r.pack_unit = ?", pack);
  if (badPrice) predicates.push("0");
  if (minPrice !== undefined) filter("r.price_minor >= ?", minPrice);
  if (maxPrice !== undefined) filter("r.price_minor <= ?", maxPrice);
  const where = `WHERE ${predicates.join(" AND ")}`;
  const count = await db.prepare(`${categoryTree}
    SELECT count(*) AS total FROM catalogue_public_review r JOIN catalogue_products p ON p.id = r.product_id ${where}
  `).bind(...bindings).first<number>("total") ?? 0;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const rawPage = params.get("page") ?? "1";
  const requestedPage = /^\d{1,8}$/.test(rawPage) ? Number(rawPage) : 1;
  const page = Math.max(1, Math.min(requestedPage, pages));
  const { results } = await db.prepare(`${categoryTree} ${listing} ${where}
    ORDER BY ${sorts[sort]} LIMIT ? OFFSET ?
  `).bind(...bindings, pageSize, (page - 1) * pageSize).all<CatalogueProduct>();
  return { categories, brands, crops, query, category, brand, crop, pack, min, max, badPrice,
    sort, page, pages, count, products: await cards(db, results), unknownCategory: Boolean(requestedCategory && !category) };
}

export async function homeCatalogue(db: D1Database, slugs: readonly string[], options: CatalogueQueryOptions = {}) {
  const statuses = statusList(options.allowDraft !== false);
  const marks = slugs.map(() => "?").join(",");
  const counts = await db.prepare(`${categoryTree}
    SELECT c.slug, (SELECT count(DISTINCT pc.product_id)
      FROM tree t JOIN catalogue_product_categories pc ON pc.category_slug = t.slug
      JOIN catalogue_products p ON p.id = pc.product_id
      WHERE t.root = c.slug AND p.publication_status IN ${statuses}) AS total
    FROM catalogue_categories c WHERE c.slug IN (${marks})
  `).bind(...slugs).all<{ slug: string; total: number }>();
  const { results } = await db.prepare(`${listing} WHERE p.publication_status IN ${statuses}
    ORDER BY r.source_product_id DESC LIMIT 8
  `).all<CatalogueProduct>();
  return {
    counts: Object.fromEntries(counts.results.map(({ slug, total }) => [slug, total])) as Record<string, number>,
    products: await cards(db, results),
  };
}

export async function seasonalCatalogue(db: D1Database, categorySlugs: readonly string[], excludeIds: readonly string[], options: CatalogueQueryOptions = {}) {
  const statuses = statusList(options.allowDraft !== false);
  const uniqueSlugs = [...new Set(categorySlugs.filter(Boolean))];
  let results: CatalogueProduct[] = [];
  if (uniqueSlugs.length) {
    const marks = uniqueSlugs.map(() => "?").join(",");
    const excluded = excludeIds.length ? `AND p.id NOT IN (${excludeIds.map(() => "?").join(",")})` : "";
    ({ results } = await db.prepare(`${categoryTree} ${listing}
      WHERE p.publication_status IN ${statuses} ${excluded}
      AND EXISTS (
        SELECT 1 FROM catalogue_product_categories pc JOIN tree t ON t.slug = pc.category_slug
        WHERE pc.product_id = p.id AND t.root IN (${marks})
      )
      ORDER BY r.source_product_id DESC LIMIT 8
    `).bind(...excludeIds, ...uniqueSlugs).all<CatalogueProduct>());
  }
  if (results.length < 4) {
    const skip = [...excludeIds, ...results.map((product) => product.id)];
    const excluded = skip.length ? `AND p.id NOT IN (${skip.map(() => "?").join(",")})` : "";
    const extra = await db.prepare(`${listing} WHERE p.publication_status IN ${statuses} ${excluded}
      ORDER BY r.source_product_id ASC LIMIT ?
    `).bind(...skip, 8 - results.length).all<CatalogueProduct>();
    results = [...results, ...extra.results];
  }
  return cards(db, results);
}

export async function productsByIds(db: D1Database, ids: readonly string[], options: CatalogueQueryOptions = {}) {
  if (!ids.length) return [] as CatalogueCard[];
  const statuses = statusList(options.allowDraft !== false);
  const marks = ids.map(() => "?").join(",");
  const { results } = await db.prepare(`${listing} WHERE p.publication_status IN ${statuses} AND p.id IN (${marks})`)
    .bind(...ids).all<CatalogueProduct>();
  const order = new Map(ids.map((id, index) => [id, index]));
  results.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return cards(db, results);
}

export async function getProductPreview(db: D1Database, pathname: string, options: CatalogueQueryOptions = {}) {
  const statuses = statusList(options.allowDraft !== false);
  const archive = await findArchive(db, pathname);
  if (!archive?.product_id) return null;
  const product = await db.prepare(`${listing} WHERE p.id = ? AND p.publication_status IN ${statuses}`)
    .bind(archive.product_id).first<CatalogueProduct>();
  if (!product) return null;
  const categories = await db.prepare(`
    SELECT c.name, url.path FROM catalogue_product_categories pc JOIN catalogue_categories c ON c.slug = pc.category_slug
    JOIN catalogue_public_paths url ON url.category_slug = c.slug WHERE pc.product_id = ?
    ORDER BY c.parent_slug IS NULL, c.name
  `).bind(product.id).all<{ name: string; path: string }>();
  const duplicate = (await db.prepare(`SELECT count(*) AS total FROM catalogue_products WHERE name = ? AND publication_status IN ${statuses}`)
    .bind(product.name).first<number>("total") ?? 0) > 1;
  const related = await db.prepare(`${listing} WHERE p.id <> ?1 AND p.publication_status IN ${statuses}
    AND EXISTS (SELECT 1 FROM catalogue_product_categories own
      JOIN catalogue_product_categories pc ON pc.category_slug = own.category_slug
      WHERE own.product_id = ?1 AND pc.product_id = p.id)
    ORDER BY p.crop = ?2 DESC, r.source_product_id DESC LIMIT 4
  `).bind(product.id, product.crop).all<CatalogueProduct>();
  const [packaging, library] = await Promise.all([
    imagesFor(db, [product.id], false), libraryFor(db, [product.id]),
  ]);
  const gallery = [...(library.get(product.id) ?? []), ...(packaging.get(product.id) ?? [])];
  return { product, duplicate, categories: categories.results, gallery,
    related: await cards(db, related.results) };
}
