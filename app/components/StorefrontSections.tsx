import type { ReactNode } from "react";
import { Link } from "react-router";
import { cropCategories, shopUrl } from "../lib/storefront";
import { Icon } from "./Icon";

export function SectionHeading({ id, title, lead }: { id: string; title: string; lead: string }) {
  return (
    <div className="section-heading">
      <h2 id={id}>{title}</h2>
      <p>{lead}</p>
    </div>
  );
}

export function CategoryGrid({ category, query, counts = {} }: {
  category?: string; query?: string; counts?: Record<string, number>;
}) {
  return (
    <ul className="crop-grid">
      {cropCategories.map(({ slug, label, image }) => (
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
}

export function StorefrontEmptyState({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="storefront-empty">
      <span className="seed-icon"><Icon name="sprout" /></span>
      <div>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

const journalTopics = [
  { title: "Първи стъпки с разсада", image: "potting.webp", width: 508, height: 508 },
  { title: "Градина на балкона", image: "balcony.webp", width: 508, height: 508 },
  { title: "От семенце до растение", image: "seedling.webp", width: 1000, height: 667 },
];

export function JournalTopics() {
  return (
    <ul className="topic-grid">
      {journalTopics.map(({ title, image, width, height }) => (
        <li className="topic" key={image}>
          <img src={`/semence-media/${image}`} alt="" width={width} height={height} loading="lazy" />
          <h3>{title}</h3>
        </li>
      ))}
    </ul>
  );
}
