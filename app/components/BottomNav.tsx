import { Link, useLocation, useRouteLoaderData } from "react-router";
import { Icon } from "./Icon";

const items = [
  { to: "/", label: "Начало", icon: "home" as const, match: (path: string) => path === "/" },
  { to: "/shop", label: "Магазин", icon: "shop" as const, match: (path: string) => path === "/shop" || path.startsWith("/produkt/") || path.startsWith("/magazin/") },
  { to: "/favorites", label: "Любими", icon: "heart" as const, match: (path: string) => path.startsWith("/favorites") },
  { to: "/cart", label: "Количка", icon: "cart" as const, match: (path: string) => path.startsWith("/cart") || path.startsWith("/checkout") },
];

export function BottomNav() {
  const { pathname } = useLocation();
  const root = useRouteLoaderData("root") as { cartCount?: number; favoriteCount?: number } | undefined;
  return (
    <nav className="bottom-nav" aria-label="Мобилна навигация">
      {items.map((item) => {
        const count = item.to === "/cart" ? root?.cartCount ?? 0 : item.to === "/favorites" ? root?.favoriteCount ?? 0 : 0;
        return (
          <Link key={item.to} to={item.to} aria-current={item.match(pathname) ? "page" : undefined}>
            <span className="bottom-nav-icon">
              <Icon name={item.icon} />
              {count > 0 ? <span className="bottom-nav-count">{count}</span> : null}
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
