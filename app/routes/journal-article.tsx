import { Link } from "react-router";
import type { Route } from "./+types/journal-article";
import { htmlSecurityHeaders } from "../lib/security";
import { cloudflareEnv } from "../modules/admin/context.server";
import { getPublishedPost } from "../modules/content/content.server";

export function headers() { return htmlSecurityHeaders(); }
export async function loader({ context, params }: Route.LoaderArgs) {
  const env = (context as {get:(k:unknown)=>unknown}).get(cloudflareEnv) as Env | undefined;
  const post = env?.DB ? await getPublishedPost(env.DB, params.slug) : null;
  if (!post) throw new Response("Not Found", { status: 404 });
  return { post };
}
export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData?.post) return [{ title: "Статия — Семенце" }];
  const post = loaderData.post;
  const url = `https://semence.bg/journal/${post.slug}`;
  return [
    { title: `${post.title} — Градински дневник | Семенце` },
    { name: "description", content: post.excerpt },
    { "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: post.title,
      description: post.excerpt,
      datePublished: post.published_at || undefined,
      dateModified: post.updated_at,
      author: post.author_name ? { "@type": "Person", name: post.author_name } : { "@type": "Organization", name: "Семенце" },
      mainEntityOfPage: url,
    } },
  ];
}
export default function JournalArticle({ loaderData }: Route.ComponentProps) {
  const { post } = loaderData;
  return (
    <main className="article-page">
      <div className="page-intro">
        <div className="container-shell">
          <Link className="back-link" to="/journal">Градински дневник</Link>
          <p className="eyebrow">{post.topic}</p>
          <h1>{post.title}</h1>
          <p>{post.excerpt}</p>
          {post.published_at && <p className="muted"><time dateTime={post.published_at}>Публикувано: {post.published_at.slice(0, 10)}</time></p>}
        </div>
      </div>
      <section className="container-shell section-block">
        <article className="prose">
          {post.body.split(/\n\s*\n/).map((para, i) => <p key={i}>{para}</p>)}
        </article>
      </section>
    </main>
  );
}
