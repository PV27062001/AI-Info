"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LocalTime } from "@/components/LocalTime";
import { KIND_LABELS, type NewsKind, type NewsRow } from "@/lib/news-kinds";

const PAGE = 30;
const KINDS = Object.keys(KIND_LABELS) as NewsKind[];

export function NewsView({ items }: { items: NewsRow[] }) {
  const [kind, setKind] = useState<NewsKind | "">("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items.filter(
      (it) => (!kind || it.kind === kind) && (!needle || `${it.title} ${it.source}`.toLowerCase().includes(needle)),
    );
  }, [items, kind, q]);

  const pick = (k: NewsKind | "") => {
    setKind(k);
    setShown(PAGE);
  };

  return (
    <>
      <div className="chips" role="group" aria-label="Type of news">
        <button type="button" className="chip" aria-pressed={kind === ""} onClick={() => pick("")}>
          All
        </button>
        {KINDS.map((k) => (
          <button key={k} type="button" className="chip" aria-pressed={kind === k} onClick={() => pick(k)}>
            {KIND_LABELS[k]}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input
          className="search"
          type="search"
          value={q}
          placeholder="Search headlines"
          aria-label="Search headlines"
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE);
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="list empty">Nothing here yet.</div>
      ) : (
        <div className="list">
          {filtered.slice(0, shown).map((it) => (
            <Link key={it.id} href={`/news/${it.id}`} prefetch={false} className="row plain">
              <span className="name" style={{ whiteSpace: "normal" }}>
                {it.title}
              </span>
              <Tag item={it} />
              <span className="meta">
                <span>{it.source}</span>
                {it.published && <LocalTime iso={it.published} mode="ago" />}
              </span>
            </Link>
          ))}
        </div>
      )}
      {filtered.length > shown && (
        <div className="more">
          <button type="button" className="btn" onClick={() => setShown((n) => n + PAGE * 2)}>
            Show more ({filtered.length - shown})
          </button>
        </div>
      )}
    </>
  );
}

/** One tag per row: points for HN, otherwise launch / model / paper. */
function Tag({ item }: { item: NewsRow }) {
  if (item.points != null) return <span className="badge">{item.points} pts</span>;
  if (item.kind === "model") return <span className="badge open-badge">model</span>;
  if (item.highlight) return <span className="badge warn">launch</span>;
  if (item.kind === "research") return <span className="badge">paper</span>;
  return <span />;
}
