import { Link } from "react-router";
import type { Route } from "./+types/journal";
import { StorefrontEmptyState } from "../components/StorefrontSections";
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
          <h1>Градински дневник</h1>
        </div>
      </div>
      <section className="container-shell section-block" aria-label="Статии">
        {posts.length ? (
          <ul className="journal-grid">
            {posts.map((post) => (
              <li key={post.id} className="journal-card">
                <p className="eyebrow">{post.topic}</p>
                <h2><Link to={`/journal/${post.slug}`}>{post.title}</Link></h2>
                <p>{post.excerpt}</p>
                {post.published_at && <p className="muted"><time dateTime={post.published_at}>{post.published_at.slice(0, 10)}</time></p>}
                <Link className="text-action" to={`/journal/${post.slug}`}>Прочети</Link>
              </li>
            ))}
          </ul>
        ) : (
          <StorefrontEmptyState title="Все още няма публикувани статии">
            <p><Link className="text-action" to="/calendar">Към градинския календар</Link></p>
          </StorefrontEmptyState>
        )}
      </section>
    </main>
  );
}
