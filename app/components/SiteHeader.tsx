import { useEffect, useRef } from "react";
import { Link, useLocation, useRouteLoaderData, useSearchParams } from "react-router";
import { cropCategories, shopUrl, vegetables } from "../lib/storefront";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { SeedSearch } from "./SeedSearch";

const navigation = [
  { to: "/shop", label: "Магазин" },
  { to: "/calendar", label: "Градински календар" },
  { to: "/journal", label: "Дневник" },
  { to: "/garden-planner", label: "Градински планер" },
];

function Navigation() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const current = pathname === "/shop" && params.get("category") === vegetables.slug
    ? shopUrl(vegetables.slug)
    : pathname;

  return (
    <nav className="main-nav" aria-label="Основна навигация">
      <ul>
        {navigation.map(({ to, label }) => (
          <li key={to}><Link to={to} aria-current={current === to || (to === "/shop" && pathname.startsWith("/shop")) ? "page" : undefined}>{label}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

function CategoryNav({ compact = false }: { compact?: boolean }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const current = pathname === "/shop" ? params.get("category") : null;
  return (
    <nav className={compact ? "mobile-category-nav" : "category-bar"} aria-label="Категории семена">
      <ul className={compact ? undefined : "container-shell"}>
        <li><Link to="/shop" aria-current={pathname === "/shop" && !current ? "page" : undefined}>Всички семена</Link></li>
        <li><Link to={shopUrl(vegetables.slug)} aria-current={current === vegetables.slug ? "page" : undefined}>{vegetables.label}</Link></li>
        {cropCategories.map(({ slug, label }) => (
          <li key={slug}>
            <Link to={shopUrl(slug)} aria-current={current === slug ? "page" : undefined}>{label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function MobileMenu() {
  const { key } = useLocation();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = menu.current;
    if (!details?.open) return;
    const focusWasInMenu = details.contains(document.activeElement);
    details.open = false;
    if (focusWasInMenu) document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [key]);

  return (
    <details className="mobile-menu" ref={menu} onKeyDown={(event) => {
      if (event.key !== "Escape" || !event.currentTarget.open) return;
      event.preventDefault();
      event.currentTarget.open = false;
      event.currentTarget.querySelector("summary")?.focus();
    }}>
      <summary aria-label="Меню">
        <span className="menu-open-icon"><Icon name="menu" /></span>
        <span className="menu-close-icon"><Icon name="close" /></span>
        <span className="menu-label">Меню</span>
      </summary>
      <div className="mobile-menu-panel">
        <SeedSearch label="Търсене в мобилното меню" />
        <Navigation />
        <CategoryNav compact />
      </div>
    </details>
  );
}

export function SiteHeader() {
  const root = useRouteLoaderData("root") as { cartCount?: number; favoriteCount?: number } | undefined;
  const cartCount = root?.cartCount ?? 0;
  const favoriteCount = root?.favoriteCount ?? 0;
  return (
    <header className="site-header">
      <div className="container-shell header-inner">
        <Logo />
        <div className="desktop-nav"><Navigation /></div>
        <div className="desktop-search"><SeedSearch label="Търсене в основната навигация" /></div>
        <div className="header-tools">
          <Link className="header-icon-link favorite-link" to="/favorites" aria-label={`Любими, ${favoriteCount} продукта`}>
            <Icon name="heart" />
            {favoriteCount > 0 ? <span>{favoriteCount}</span> : null}
          </Link>
          <Link className="header-icon-link cart-link" to="/cart" aria-label={`Количка, ${cartCount} артикула`}>
            <Icon name="cart" />
            <span>{cartCount}</span>
          </Link>
        </div>
        <MobileMenu />
      </div>
      <CategoryNav />
    </header>
  );
}
