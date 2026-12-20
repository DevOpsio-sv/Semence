import { useEffect, useRef } from "react";
import { Link, useLocation, useRouteLoaderData, useSearchParams } from "react-router";
import { cropCategories, shopUrl, vegetables } from "../lib/storefront";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { SeedSearch } from "./SeedSearch";

const catalogueLinks = [
  { to: "/calendar", label: "Градински календар" },
  { to: "/garden-planner", label: "Градински планер" },
  { to: "/journal", label: "Съвети" },
];
const shopFilterKeys = ["category", "brand", "crop", "pack", "min", "max", "sort"] as const;

function Navigation() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const currentCategory = pathname === "/shop" ? params.get("category") : null;

  return (
    <nav className="main-nav" aria-label="Основна навигация">
      <Link className="nav-catalogue" to="/shop" aria-current={pathname === "/shop" && !currentCategory ? "page" : undefined}>
        <Icon name="menu" />
        Каталог
      </Link>
      <ul>
        {catalogueLinks.map(({ to, label }) => {
          const category = to.startsWith("/shop?category=") ? to.slice("/shop?category=".length) : null;
          const current = category
            ? currentCategory === category
            : pathname === to || pathname.startsWith(`${to}/`);
          return (
            <li key={to}>
              <Link to={to} aria-current={current ? "page" : undefined}>{label}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function DesktopSearch() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const onShop = pathname === "/shop";
  const extra: Record<string, string> = {};
  if (onShop) {
    for (const key of shopFilterKeys) {
      const value = params.get(key);
      if (value) extra[key] = value;
    }
  }
  return (
    <div className="desktop-search">
      <SeedSearch
        label="Търсене в основната навигация"
        query={onShop ? params.get("q") ?? "" : undefined}
        extra={onShop ? extra : undefined}
      />
    </div>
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
        <nav className="main-nav" aria-label="Основна навигация">
          <ul>
            <li><Link to="/shop">Магазин</Link></li>
            <li><Link to="/calendar">Градински календар</Link></li>
            <li><Link to="/journal">Дневник</Link></li>
            <li><Link to="/garden-planner">Градински планер</Link></li>
            <li><Link to="/favorites">Любими</Link></li>
            <li><Link to="/info/contact">Контакт</Link></li>
          </ul>
        </nav>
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
      <div className="utility-bar">
        <p className="utility-inner">
          <Icon name="truck" />
          Безплатна доставка със Спиди при поръчки над 25 €
        </p>
      </div>
      <div className="container-shell header-inner">
        <MobileMenu />
        <Logo />
        <DesktopSearch />
        <div className="header-tools">
          <Link className="header-icon-link favorite-link" to="/favorites" aria-label={`Любими, ${favoriteCount} продукта`}>
            <Icon name="heart" />
            <span className="header-tool-label">Любими</span>
            {favoriteCount > 0 ? <span className="header-count">{favoriteCount}</span> : null}
          </Link>
          <Link className="header-icon-link cart-link" to="/cart" aria-label={`Количка, ${cartCount} артикула`}>
            <Icon name="cart" />
            <span className="header-tool-label">Количка</span>
            <span className="header-count">{cartCount}</span>
          </Link>
        </div>
      </div>
      <div className="header-search">
        <div className="container-shell">
          <SeedSearch label="Търсене на продукти" />
        </div>
      </div>
      <div className="desktop-nav">
        <div className="container-shell">
          <Navigation />
        </div>
      </div>
    </header>
  );
}
