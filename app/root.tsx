import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
} from "react-router";

import type { Route } from "./+types/root";
import { SiteHeader } from "./components/SiteHeader";
import { SiteFooter } from "./components/SiteFooter";
import { BottomNav } from "./components/BottomNav";
import { htmlSecurityHeaders } from "./lib/security";
import { cloudflareEnv } from "./modules/admin/context.server";
import { commerceEnabled } from "./modules/runtime/environment.server";
import { loadCart, readCartId } from "./modules/commerce/cart.server";
import { purchaseOptions } from "./modules/commerce/purchase-context.server";
import { readFavoriteIds } from "./modules/commerce/favorites.server";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/semence-media/favicon.png", type: "image/png" },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  return (
    <html lang="bg-BG">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="referrer" content="same-origin" />
        <Meta />
        <Links />
      </head>
      <body className={admin ? "admin-mode" : undefined}>
        {admin ? null : (
          <a className="skip-link" href="#main-content">
            Прескочи към съдържанието
          </a>
        )}
        {admin ? null : <SiteHeader />}
        <div id="main-content" tabIndex={-1}>
          {children}
        </div>
        {admin ? null : <SiteFooter />}
        {admin ? null : <BottomNav />}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.get(cloudflareEnv);
  const url = new URL(request.url);
  const commerce = Boolean(env && commerceEnabled(env, url, { viteDev: import.meta.env.DEV, viteMode: import.meta.env.MODE }));
  let cartCount = 0;
  if (env?.DB) {
    try {
      const cartId = await readCartId(request);
      if (cartId) cartCount = (await loadCart(env.DB, cartId, purchaseOptions(env, request))).itemCount;
    } catch {
      cartCount = 0;
    }
  }
  const favoriteIds = await readFavoriteIds(request);
  return { cartCount, commerce, favoriteIds, favoriteCount: favoriteIds.length };
}

export default function App() {
  return <Outlet />;
}

export function headers(): HeadersInit {
  return htmlSecurityHeaders();
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let title = "Възникна грешка";
  let message = "Нещо се обърка. Моля, опитайте отново.";
  let status = 500;

  if (isRouteErrorResponse(error)) {
    status = error.status;
    if (error.status === 404) {
      title = "Страницата не е намерена";
      message = "Търсената страница не съществува или е преместена.";
    } else {
      title = `Грешка ${error.status}`;
      message = error.statusText || message;
    }
  }

  return (
    <main className="page-main">
      <div className="container-shell">
        <div className="empty-state" role="alert">
          <p className="status-pill">Грешка {status}</p>
          <h1>{title}</h1>
          <p>{message}</p>
          <p>
            <a className="btn-primary" href="/">Към началната страница</a>
          </p>
        </div>
      </div>
    </main>
  );
}
