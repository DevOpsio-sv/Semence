import { Link, redirect } from "react-router";
import type { Route } from "./+types/favorites";
import { ProductCards } from "../components/CataloguePreview";
import { htmlSecurityHeaders } from "../lib/security";
import { productsByIds } from "../modules/catalogue/browse.server";
import { cataloguePreview } from "../modules/catalogue/preview-context.server";
import { cloudflareEnv } from "../modules/admin/context.server";
import { attachCardAvailability } from "../modules/commerce/catalog.server";
import { purchaseOptions } from "../modules/commerce/purchase-context.server";
import { readFavoriteIds, safeReturnPath, serializeFavoriteIds, toggleFavoriteId } from "../modules/commerce/favorites.server";
import "../styles/catalogue.css";

export function headers() { return htmlSecurityHeaders(); }
export function meta() { return [{ title: "Любими — Семенце" }]; }

export async function loader({ request, context }: Route.LoaderArgs) {
  const ids = await readFavoriteIds(request);
  const db = context.get(cataloguePreview);
  const env = context.get(cloudflareEnv);
  const options = env ? purchaseOptions(env, request) : { allowDraft: true, devUnknownStockPurchasable: false };
  let products = db ? await productsByIds(db, ids, options) : [];
  if (env?.DB) products = await attachCardAvailability(env.DB, products, options);
  return { products };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const intent = String(form.get("intent") || "");
  const productId = String(form.get("product_id") || "");
  const ids = await readFavoriteIds(request);
  const next = intent === "toggle" ? toggleFavoriteId(ids, productId) : ids;
  return redirect(safeReturnPath(request), {
    headers: { "Set-Cookie": await serializeFavoriteIds(request, next) },
  });
}

export default function FavoritesPage({ loaderData }: Route.ComponentProps) {
  return (
    <main className="container-shell commerce-page favorites-page">
      <h1>Любими</h1>
      {loaderData.products.length ? (
        <ProductCards products={loaderData.products} />
      ) : (
        <div className="storefront-empty">
          <p>Все още нямаш запазени семена.</p>
          <p><Link className="btn-primary" to="/shop">Към магазина</Link></p>
        </div>
      )}
    </main>
  );
}
