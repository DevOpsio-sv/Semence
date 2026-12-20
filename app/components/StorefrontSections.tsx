import type { ReactNode } from "react";
import { Link } from "react-router";
import { cropCategories, shopUrl, vegetables } from "../lib/storefront";

export function SectionHeading({ id, title, lead, action }: { id: string; title: string; lead?: string; action?: ReactNode }) {
  return (
    <div className="section-heading">
      <div>
        <h2 id={id}>{title}</h2>
        {lead ? <p>{lead}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function CategoryGrid({ category, query, counts = {}, compact = false }: {
  category?: string; query?: string; counts?: Record<string, number>; compact?: boolean;
}) {
  const items = compact
    ? cropCategories
    : [
      { slug: vegetables.slug, label: vegetables.label, image: "harvest-basket.webp" },
      ...cropCategories,
    ];
  const list = (
    <ul className={compact ? "category-scroller" : "crop-grid"}>
      {items.map(({ slug, label, image }) => (
        <li key={slug}>
          <Link className="crop-link" to={shopUrl(slug, query)}
            aria-label={`${label}${counts[slug] !== undefined ? `, ${counts[slug]} продукта` : ""}`}
            aria-current={category === slug ? "page" : undefined}>
            <img className="crop-image" src={`/semence-media/${image}`} width={512} height={512} alt="" loading="lazy" />
            <span>{label}{counts[slug] !== undefined && <small className="crop-count" aria-hidden="true">{counts[slug]}</small>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return compact ? <div className="category-scroll-wrap">{list}</div> : list;
}

export function StorefrontEmptyState({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="storefront-empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
