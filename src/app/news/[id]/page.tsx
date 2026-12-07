import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/LocalTime";
import { PageHeader } from "@/components/PageHeader";
import { Prose } from "@/components/Prose";
import { getNews } from "@/lib/news";
import { KIND_LABELS } from "@/lib/news-kinds";

export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const item = (await getNews()).items.find((i) => i.id === id);
  return { title: item ? item.title : "News item not found" };
}

/** In-app reader: the item's text as plain text (never the source's HTML), then links out. */
export default async function NewsItemPage({ params }: Props) {
  const { id } = await params;
  const news = await getNews();
  const it = news.items.find((i) => i.id === id);
  if (!it) notFound();
  const related = news.items.filter((i) => i.source === it.source && i.id !== it.id).slice(0, 4);

  return (
    <article className="stack">
      <PageHeader title={it.title} back={{ href: "/news", label: "News" }} />
      <div className="reader-meta" style={{ marginTop: -6 }}>
        <span className="badge">{KIND_LABELS[it.kind]}</span>
        <span>{it.source}</span>
        {it.author && it.author !== it.source && <span>{it.author}</span>}
        {it.published && <LocalTime iso={it.published} />}
        {it.points != null && <span>{it.points} points</span>}
        {it.comments != null && <span>{it.comments} comments</span>}
      </div>

      {it.summary ? (
        <Prose text={it.summary} />
      ) : (
        <p className="muted">The source shares only a headline for this item.</p>
      )}

      <div className="badges">
        <a className="btn primary" href={it.url} target="_blank" rel="noopener noreferrer">
          Read original ↗
        </a>
        {it.discussionUrl && it.discussionUrl !== it.url && (
          <a className="btn" href={it.discussionUrl} target="_blank" rel="noopener noreferrer">
            Discussion ↗
          </a>
        )}
        {it.modelKey && (
          <Link className="btn" href={`/models/${it.modelKey}`} prefetch={false}>
            Model page
          </Link>
        )}
      </div>

      {related.length > 0 && (
        <section className="stack" style={{ gap: 8, marginTop: 8 }}>
          <h2>More from {it.source}</h2>
          <div className="list">
            {related.map((r) => (
              <Link key={r.id} href={`/news/${r.id}`} prefetch={false} className="row plain">
                <span className="name" style={{ whiteSpace: "normal" }}>
                  {r.title}
                </span>
                <span />
                <span className="meta">{r.published && <LocalTime iso={r.published} mode="ago" />}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
