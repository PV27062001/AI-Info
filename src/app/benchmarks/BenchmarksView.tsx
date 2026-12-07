"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Segmented, Sheet } from "@/components/Sheet";
import * as fmt from "@/lib/format";
import { sectorHref as href } from "@/lib/sector-shared";
import type { BoardRow, Sector } from "@/lib/sectors";

type Sort = "rank" | "value" | "price" | "newest";
type Licence = "all" | "open" | "closed";

type Filters = {
  sort: Sort;
  maxInput: string;
  minContext: string;
  licence: Licence;
  org: string;
  modality: string;
  released: string;
};

const DEFAULTS: Filters = { sort: "rank", maxInput: "", minContext: "", licence: "all", org: "", modality: "", released: "" };

const SORTS = [
  ["rank", "Rank"],
  ["value", "Value"],
  ["price", "Cheapest"],
  ["newest", "Newest"],
] as const;
const PRICES = [
  ["", "Any"],
  ["0", "Free"],
  ["1", "≤$1"],
  ["3", "≤$3"],
  ["10", "≤$10"],
] as const;
const CONTEXTS = [
  ["", "Any"],
  ["128000", "128K+"],
  ["200000", "200K+"],
  ["1000000", "1M+"],
] as const;
const LICENCES = [
  ["all", "All"],
  ["open", "Open"],
  ["closed", "Closed"],
] as const;

const PAGE = 25;

/** Rating per dollar of blended (3:1) price. */
function valueOf(r: BoardRow): number | null {
  const b = fmt.blended(r.inputPrice, r.outputPrice);
  return b == null || b <= 0 ? null : r.rating / b;
}

function best(rows: BoardRow[], by: (r: BoardRow) => number | null): BoardRow | null {
  let top: BoardRow | null = null;
  let topValue = -Infinity;
  for (const r of rows) {
    const v = by(r);
    if (v != null && v > topValue) {
      top = r;
      topValue = v;
    }
  }
  return top;
}

export function BenchmarksView({ sectors, sector, rows }: { sectors: Sector[]; sector: Sector; rows: BoardRow[] }) {
  const [f, setF] = useState<Filters>(DEFAULTS);
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [sheet, setSheet] = useState<"filters" | "sectors" | null>(null);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setF((prev) => ({ ...prev, [key]: value }));
    setShown(PAGE);
  };

  const orgs = useMemo(() => [...new Set(rows.map((r) => r.organization))].sort(), [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const maxIn = f.maxInput === "" ? null : Number(f.maxInput);
    const minCtx = f.minContext === "" ? null : Number(f.minContext);
    const since = f.released === "" ? null : Date.now() - Number(f.released) * 86400_000;
    const list = rows.filter((r) => {
      if (needle && !`${r.name} ${r.organization}`.toLowerCase().includes(needle)) return false;
      if (maxIn != null && (r.inputPrice == null || r.inputPrice > maxIn)) return false;
      if (minCtx != null && (r.contextWindow ?? 0) < minCtx) return false;
      if (f.licence === "open" && !r.openWeight) return false;
      if (f.licence === "closed" && r.openWeight !== false) return false;
      if (f.org && r.organization !== f.org) return false;
      if (f.modality && !r.inputModalities.includes(f.modality)) return false;
      if (since != null && (!r.releaseDate || Date.parse(r.releaseDate) < since)) return false;
      return true;
    });
    const by: Record<Sort, (a: BoardRow, b: BoardRow) => number> = {
      rank: (a, b) => a.rank - b.rank,
      value: (a, b) => (valueOf(b) ?? -1) - (valueOf(a) ?? -1),
      price: (a, b) =>
        (fmt.blended(a.inputPrice, a.outputPrice) ?? Infinity) - (fmt.blended(b.inputPrice, b.outputPrice) ?? Infinity),
      newest: (a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""),
    };
    return list.sort((a, b) => by[f.sort](a, b) || a.rank - b.rank);
  }, [rows, f, q]);

  const main = sectors.filter((s) => s.main);
  const top = best(filtered, (r) => -r.rank);
  const value = best(filtered, valueOf);
  const open = best(
    filtered.filter((r) => r.openWeight),
    (r) => -r.rank,
  );
  const ratings = rows.map((r) => r.rating);
  const lo = Math.min(...ratings);
  const hi = Math.max(...ratings);
  // Bars show where a model sits between the 50th and the 1st model of this sector.
  const barWidth = (r: number) => (hi > lo ? 8 + ((r - lo) / (hi - lo)) * 92 : 100);
  const active = (Object.keys(DEFAULTS) as (keyof Filters)[]).filter((k) => k !== "sort" && f[k] !== DEFAULTS[k]).length;

  return (
    <>
      <nav className="chips" aria-label="Work sector">
        {main.map((s) => (
          <Link key={s.id} href={href(s.id)} prefetch={false} className="chip" aria-current={s.id === sector.id ? "page" : undefined}>
            {s.label}
          </Link>
        ))}
        {!sector.main && (
          <Link href={href(sector.id)} prefetch={false} className="chip" aria-current="page">
            {sector.label}
          </Link>
        )}
        <button type="button" className="chip" onClick={() => setSheet("sectors")}>
          More ▾
        </button>
      </nav>

      <details className="sector-line">
        <summary>
          {sector.blurb} {sector.benchmarks.length > 0 && <span>Benchmarks ▾</span>}
        </summary>
        {sector.benchmarks.length > 0 && (
          <div className="badges">
            {sector.benchmarks.map((b) => (
              <span key={b} className="badge">
                {b}
              </span>
            ))}
          </div>
        )}
      </details>

      <div className="toolbar">
        <input
          className="search"
          type="search"
          value={q}
          placeholder="Search the top 50"
          aria-label="Search models"
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE);
          }}
        />
        <button type="button" className="btn" onClick={() => setSheet("filters")}>
          Filters
          {active > 0 && <span className="count-dot">{active}</span>}
        </button>
      </div>

      {filtered.length > 0 && (
        <div className="picks">
          <Pick label="Top" row={top} />
          <Pick label="Value" row={value} />
          <Pick label="Open" row={open} />
        </div>
      )}

      <div className="list-foot">
        <span>
          {filtered.length === rows.length ? `Top ${rows.length}` : `${filtered.length} of top ${rows.length}`}
        </span>
        <span>Rating · price in / out per 1M</span>
      </div>

      {filtered.length === 0 ? (
        <div className="list empty">
          No models match.{" "}
          <button type="button" className="link-btn" onClick={() => setF({ ...DEFAULTS, sort: f.sort })}>
            Clear filters
          </button>
        </div>
      ) : (
        <div className="list">
          {filtered.slice(0, shown).map((r) => (
            <Link key={r.key} href={`/models/${r.key}`} prefetch={false} className="row">
              <span className="rank">{r.rank}</span>
              <span className="name">{r.name}</span>
              <span className="score">{r.rating.toFixed(1)}</span>
              <span className="meta">
                <span>{r.organization}</span>
                {r.openWeight && <span className="open">open</span>}
                {(r.inputPrice != null || r.outputPrice != null) && (
                  <span>
                    {fmt.price(r.inputPrice)} / {fmt.price(r.outputPrice)}
                  </span>
                )}
                {r.contextWindow ? <span>{fmt.tokens(r.contextWindow)}</span> : null}
              </span>
              <span className="bar" aria-hidden="true">
                <i style={{ width: `${barWidth(r.rating)}%` }} />
              </span>
            </Link>
          ))}
        </div>
      )}
      {filtered.length > shown && (
        <div className="more">
          <button type="button" className="btn" onClick={() => setShown((n) => n + PAGE)}>
            Show more ({filtered.length - shown})
          </button>
        </div>
      )}
      <p className="muted small" style={{ marginTop: 10 }}>
        Rating is LLM Stats&apos; TrueSkill score across this sector&apos;s benchmarks (higher is better).
      </p>

      <Sheet open={sheet === "sectors"} onClose={() => setSheet(null)} title="All sectors">
        <div className="sheet-list">
          {sectors.map((s) => (
            <Link
              key={s.id}
              href={href(s.id)}
              prefetch={false}
              className="chip"
              aria-current={s.id === sector.id ? "page" : undefined}
              onClick={() => setSheet(null)}
            >
              {s.label} <span>{s.modelCount}</span>
            </Link>
          ))}
        </div>
      </Sheet>

      <Sheet
        open={sheet === "filters"}
        onClose={() => setSheet(null)}
        title="Filters"
        action={
          active > 0 || f.sort !== "rank" ? (
            <button type="button" className="link-btn" onClick={() => setF(DEFAULTS)}>
              Reset
            </button>
          ) : null
        }
        footer={
          <button type="button" className="btn primary block" onClick={() => setSheet(null)}>
            Show {filtered.length} models
          </button>
        }
      >
        <Segmented label="Sort" value={f.sort} options={SORTS} onChange={(v) => set("sort", v)} />
        <Segmented label="Max input price / 1M tokens" value={f.maxInput} options={PRICES} onChange={(v) => set("maxInput", v)} />
        <Segmented label="Context window" value={f.minContext} options={CONTEXTS} onChange={(v) => set("minContext", v)} />
        <Segmented label="Licence" value={f.licence} options={LICENCES} onChange={(v) => set("licence", v)} />
        <label className="field">
          <span className="label">Company</span>
          <select value={f.org} onChange={(e) => set("org", e.target.value)}>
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
          <select value={f.modality} onChange={(e) => set("modality", e.target.value)}>
            <option value="">Any</option>
            <option value="image">Images</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
            <option value="file">Files / PDF</option>
          </select>
        </label>
        <label className="field">
          <span className="label">Released</span>
          <select value={f.released} onChange={(e) => set("released", e.target.value)}>
            <option value="">Any time</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 3 months</option>
            <option value="365">Last year</option>
          </select>
        </label>
      </Sheet>
    </>
  );
}

function Pick({ label, row }: { label: string; row: BoardRow | null }) {
  if (!row) {
    return (
      <div className="pick">
        <small>{label}</small>
        <b className="muted">—</b>
      </div>
    );
  }
  return (
    <Link href={`/models/${row.key}`} prefetch={false} className="pick">
      <small>{label}</small>
      <b>{row.name}</b>
    </Link>
  );
}
