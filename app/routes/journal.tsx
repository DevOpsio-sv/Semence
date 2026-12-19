import { Link } from "react-router";
import type { Route } from "./+types/journal";
import { Icon } from "../components/Icon";
import { JournalTopics, SectionHeading, StorefrontEmptyState } from "../components/StorefrontSections";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { listPublishedPosts } from "../modules/content/content.server";

export function meta() {
  return [
    { title: "Градински дневник — Семенце" },
    { name: "description", content: "Практични статии за градината, сезона и работата със семена." },
  ];
}
export function headers(): HeadersInit { return htmlSecurityHeaders(); }

export async function loader({ context }: Route.LoaderArgs) {
  const env = (context as { get: (k: unknown) => unknown }).get(cloudflareEnv) as Env | undefined;
  const posts = env?.DB ? await listPublishedPosts(env.DB).catch(() => []) : [];
  return { posts };
}

export default function Journal({ loaderData }: Route.ComponentProps) {
  const { posts } = loaderData;
  return (
    <main>
      <div className="page-intro">
        <div className="container-shell">
          <Link className="back-link" to="/">Начало</Link>
          <h1>Градински дневник</h1>
          <p>Практични бележки за сеитба, разсад, грижи и сезонна работа в градината.</p>
        </div>
      </div>
      <section className="container-shell section-block" aria-labelledby="journal-posts-title">
        <SectionHeading id="journal-posts-title" title="Публикувани статии" lead={posts.length ? "Най-новите публикации от дневника." : "Когато има публикувана статия, тя ще се появи тук."} />
        {posts.length ? (
          <ul className="journal-grid">
            {posts.map((post) => (
              <li key={post.id} className="journal-card">
                <p className="eyebrow">{post.topic}</p>
                <h2><Link to={`/journal/${post.slug}`}>{post.title}</Link></h2>
                <p>{post.excerpt}</p>
                {post.published_at && <p className="muted"><time dateTime={post.published_at}>{post.published_at.slice(0, 10)}</time></p>}
                <Link className="text-action" to={`/journal/${post.slug}`}>Прочети <Icon name="arrow" /></Link>
              </li>
            ))}
          </ul>
        ) : (
          <StorefrontEmptyState title="Все още няма публикувани статии">
            <p>Работим по съдържанието. Междувременно можеш да разгледаш календара и каталога.</p>
          </StorefrontEmptyState>
        )}
      </section>
      {!posts.length && (
        <section className="container-shell section-block" aria-labelledby="journal-topics-title">
          <SectionHeading id="journal-topics-title" title="Теми в подготовка" lead="Примерни теми. Ще бъдат публикувани само след редакция." />
          <JournalTopics />
        </section>
      )}
      <section className="container-shell section-block">
        <Link className="text-action onward-link" to="/calendar">Към градинския календар <Icon name="arrow" /></Link>
      </section>
    </main>
  );
}
