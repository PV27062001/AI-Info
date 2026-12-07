"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Segmented, Sheet } from "@/components/Sheet";
import type { CatalogCard } from "@/lib/catalog";
import * as fmt from "@/lib/format";

type Quick = "all" | "open" | "free" | "vision" | "benchmarked";
type Sort = "newest" | "name" | "cheapest" | "context";

const QUICK: [Quick, string][] = [
  ["all", "All"],
  ["open", "Open weights"],
  ["free", "Free"],
  ["vision", "Vision"],
  ["benchmarked", "Benchmarked"],
];
const SORTS = [
  ["newest", "Newest"],
  ["name", "A–Z"],
  ["cheapest", "Cheapest"],
  ["context", "Context"],
] as const;
const CONTEXTS = [
  ["", "Any"],
  ["128000", "128K+"],
  ["200000", "200K+"],
  ["1000000", "1M+"],
] as const;

const PAGE = 30;

const QUICK_TEST: Record<Quick, (m: CatalogCard) => boolean> = {
  all: () => true,
  open: (m) => Boolean(m.openWeight),
  free: (m) => m.inputPrice === 0 && m.outputPrice === 0,
  vision: (m) => m.inputModalities.includes("image"),
  benchmarked: (m) => Object.keys(m.topScores).length > 0,
};

export function ModelsView({ models }: { models: CatalogCard[] }) {
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState<Quick>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [org, setOrg] = useState("");
  const [minContext, setMinContext] = useState("");
  const [modality, setModality] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [sheetOpen, setSheetOpen] = useState(false);

  const orgs = useMemo(() => [...new Set(models.map((m) => m.organization))].sort((a, b) => a.localeCompare(b)), [models]);
  const hasBench = useMemo(() => models.some(QUICK_TEST.benchmarked), [models]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const minCtx = minContext === "" ? null : Number(minContext);
    const list = models.filter((m) => {
      if (!QUICK_TEST[quick](m)) return false;
      if (needle && !`${m.name} ${m.organization} ${m.key}`.toLowerCase().includes(needle)) return false;
      if (org && m.organization !== org) return false;
      if (minCtx != null && (m.contextWindow ?? 0) < minCtx) return false;
      if (modality && !m.inputModalities.includes(modality)) return false;
      return true;
    });
    const by: Record<Sort, (a: CatalogCard, b: CatalogCard) => number> = {
      newest: (a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""),
      name: (a, b) => a.name.localeCompare(b.name),
      cheapest: (a, b) =>
        (fmt.blended(a.inputPrice, a.outputPrice) ?? Infinity) - (fmt.blended(b.inputPrice, b.outputPrice) ?? Infinity),
      context: (a, b) => (b.contextWindow ?? 0) - (a.contextWindow ?? 0),
    };
    return list.sort((a, b) => by[sort](a, b) || a.name.localeCompare(b.name));
  }, [models, q, quick, org, minContext, modality, sort]);

  const active = [org, minContext, modality].filter(Boolean).length + (sort !== "newest" ? 1 : 0);
  const reset = () => {
    setSort("newest");
    setOrg("");
    setMinContext("");
    setModality("");
    setShown(PAGE);
  };

  return (
    <>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          value={q}
          placeholder={`Search ${models.length} models`}
          aria-label="Search models"
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE);
          }}
        />
        <button type="button" className="btn" onClick={() => setSheetOpen(true)}>
          Filters
          {active > 0 && <span className="count-dot">{active}</span>}
        </button>
      </div>

      <div className="chips" role="group" aria-label="Quick filter">
        {QUICK.filter(([v]) => v !== "benchmarked" || hasBench).map(([v, label]) => (
          <button
            key={v}
            type="button"
            className="chip"
            aria-pressed={quick === v}
            onClick={() => {
              setQuick(v);
              setShown(PAGE);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="list-foot">
        <span>{filtered.length} models</span>
        <span>Price in / out per 1M tokens</span>
      </div>

      {filtered.length === 0 ? (
        <div className="list empty">No models match.</div>
      ) : (
        <div className="list">
          {filtered.slice(0, shown).map((m) => (
            <Link key={m.key} href={`/models/${m.key}`} prefetch={false} className="row plain">
              <span className="name">{m.name}</span>
              <span className={`badge ${m.openWeight ? "open-badge" : ""}`}>{m.openWeight ? "Open" : m.openWeight === false ? "Closed" : "—"}</span>
              <span className="meta">
                <span>{m.organization}</span>
                {m.contextWindow ? <span>{fmt.tokens(m.contextWindow)} ctx</span> : null}
                {(m.inputPrice != null || m.outputPrice != null) && (
                  <span>
                    {fmt.price(m.inputPrice)} / {fmt.price(m.outputPrice)}
                  </span>
                )}
                {m.releaseDate && <span>{fmt.date(m.releaseDate)}</span>}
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

      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Filters"
        action={
          active > 0 ? (
            <button type="button" className="link-btn" onClick={reset}>
              Reset
            </button>
          ) : null
        }
        footer={
          <button type="button" className="btn primary block" onClick={() => setSheetOpen(false)}>
            Show {filtered.length} models
          </button>
        }
      >
        <Segmented label="Sort" value={sort} options={SORTS} onChange={setSort} />
        <Segmented
          label="Context window"
          value={minContext}
          options={CONTEXTS}
          onChange={(v) => {
            setMinContext(v);
            setShown(PAGE);
          }}
        />
        <label className="field">
          <span className="label">Company</span>
          <select
            value={org}
            onChange={(e) => {
              setOrg(e.target.value);
              setShown(PAGE);
            }}
          >
            <option value="">All companies</option>
            {orgs.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="label">Accepts input</span>
          <select
            value={modality}
            onChange={(e) => {
              setModality(e.target.value);
              setShown(PAGE);
            }}
          >
            <option value="">Any</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="file">Files / PDF</option>
          </select>
        </label>
      </Sheet>
    </>
  );
}
