import { getCatalog } from "./catalog";
import type { SourceStatus } from "./http";
import { getRanking, hasLlmStatsKey, listBenchmarks } from "./llmstats";

/**
 * Work sectors (coding, math, vision, ...) are the category ids LLM Stats uses in `top_scores`.
 * The order of models inside a sector comes from /rankings (TrueSkill), not from `top_scores`:
 * top_scores holds each model's best raw score per category, on mixed scales (0–1, Elo, dollars),
 * so it cannot be compared across models.
 */
export type Sector = { id: string; label: string; blurb: string; benchmarks: string[]; modelCount: number; main: boolean };

export type BoardRow = {
  key: string;
  rank: number;
  name: string;
  organization: string;
  rating: number;
  benchmarks: number;
  openWeight: boolean | null;
  inputPrice: number | null;
  outputPrice: number | null;
  contextWindow: number | null;
  releaseDate: string | null;
  inputModalities: string[];
};

export type Board =
  | { ok: true; sectors: Sector[]; sector: Sector; rows: BoardRow[]; rankedAt: string | null; sources: SourceStatus[] }
  | { ok: false; message: string; needsKey: boolean; sources: SourceStatus[]; sectors?: Sector[]; sector?: Sector };

const KNOWN: Record<string, { label: string; blurb: string }> = {
  code: { label: "Coding", blurb: "Writing, fixing and reviewing code; software-engineering tasks." },
  math: { label: "Math", blurb: "Competition maths, proofs and step-by-step calculation." },
  vision: { label: "Vision", blurb: "Understanding images, charts, documents and screenshots." },
  multimodal: { label: "Multimodal", blurb: "Mixed text, image, audio and video understanding." },
  reasoning: { label: "Reasoning", blurb: "Hard multi-step problems and graduate-level science questions." },
  agents: { label: "Agents", blurb: "Long, autonomous multi-step tasks with tools." },
  tool_use: { label: "Tool use", blurb: "Calling functions and APIs correctly." },
  long_context: { label: "Long context", blurb: "Finding and using facts across very long inputs." },
  general: { label: "General knowledge", blurb: "Broad knowledge across many subjects." },
  writing: { label: "Writing", blurb: "Creative and professional writing quality." },
  multilingual: { label: "Multilingual", blurb: "Quality in languages other than English." },
  instruction_following: { label: "Instruction following", blurb: "Doing exactly what the prompt asks." },
  healthcare: { label: "Healthcare", blurb: "Medical knowledge and clinical reasoning." },
  finance: { label: "Finance", blurb: "Financial analysis and reasoning." },
  legal: { label: "Legal", blurb: "Legal knowledge and reasoning." },
  "3d": { label: "3D", blurb: "Understanding and generating 3D content." },
};

// LLM Stats uses some near-duplicate category ids; they fold into the main id.
const ALIASES: Record<string, string> = { coding: "code", agentic: "agents", image: "vision" };

// The six chips on Benchmarks, in this order; every other sector sits in the "More" sheet, alphabetically.
const MAIN = ["code", "math", "vision", "reasoning", "agents", "long_context"];
export { DEFAULT_SECTOR } from "./sector-shared";

export function canonicalSector(id: string): string {
  return ALIASES[id.toLowerCase()] ?? id;
}

function describe(id: string): { label: string; blurb: string } {
  const known = KNOWN[id.toLowerCase()];
  if (known) return known;
  const label = id.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { label, blurb: `Models ranked across LLM Stats' ${label.toLowerCase()} benchmarks.` };
}

/** All sectors, from the categories present in the model list (no extra call) plus benchmark names (cached list). */
export async function getSectors(): Promise<{ ok: boolean; sectors: Sector[]; message: string; sources: SourceStatus[] }> {
  const [catalog, benchRes] = await Promise.all([getCatalog(), listBenchmarks()]);
  const lsSource = catalog.sources.find((s) => s.name === "LLM Stats")!;
  if (!catalog.hasBenchmarks) {
    return { ok: false, sectors: [], message: lsSource.message ?? "Benchmark data is unavailable.", sources: catalog.sources };
  }

  const counts = new Map<string, number>();
  for (const m of catalog.models) {
    const seen = new Set(Object.keys(m.topScores).map(canonicalSector));
    for (const id of seen) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  const benchByCategory = new Map<string, { name: string; count: number }[]>();
  for (const b of benchRes.ok ? benchRes.data : []) {
    for (const raw of b.categories ?? []) {
      const c = canonicalSector(raw);
      benchByCategory.set(c, [...(benchByCategory.get(c) ?? []), { name: b.name, count: b.model_count ?? 0 }]);
    }
  }

  const rank = (id: string) => (MAIN.includes(id) ? MAIN.indexOf(id) : MAIN.length);
  const sectors: Sector[] = [...counts.keys()]
    .sort((a, b) => rank(a) - rank(b) || describe(a).label.localeCompare(describe(b).label))
    .map((id) => ({
      id,
      ...describe(id),
      modelCount: counts.get(id) ?? 0,
      main: MAIN.includes(id),
      benchmarks: [...new Set((benchByCategory.get(id) ?? []).sort((a, b) => b.count - a.count).map((b) => b.name))].slice(0, 8),
    }));

  const sources = [...catalog.sources];
  if (!benchRes.ok) sources.push({ name: "LLM Stats benchmarks", url: "https://llm-stats.com", ok: false, message: benchRes.message });
  return { ok: true, sectors, message: "", sources };
}

/** One sector's leaderboard: the LLM Stats ranking joined with prices and context from the catalog. */
export async function getBoard(sectorId: string): Promise<Board | null> {
  const id = canonicalSector(sectorId);
  const s = await getSectors();
  if (!s.ok) return { ok: false, message: s.message, needsKey: !hasLlmStatsKey(), sources: s.sources };
  const sector = s.sectors.find((x) => x.id === id);
  if (!sector) return null;

  const [catalog, ranking] = await Promise.all([getCatalog(), getRanking(id)]);
  if (!ranking.ok) {
    return { ok: false, message: ranking.message, needsKey: false, sources: s.sources, sectors: s.sectors, sector };
  }
  const byKey = new Map(catalog.models.map((m) => [m.key, m]));
  const rows: BoardRow[] = ranking.data.models.map((r) => {
    const m = byKey.get(r.model_id);
    return {
      key: m?.key ?? r.model_id,
      rank: r.rank,
      name: m?.name ?? r.model_name,
      organization: m?.organization ?? r.organization,
      rating: r.conservative_rating,
      benchmarks: r.benchmarks_evaluated,
      openWeight: m?.openWeight ?? r.open_weight,
      inputPrice: m?.inputPrice ?? r.min_input_price,
      outputPrice: m?.outputPrice ?? null,
      contextWindow: m?.contextWindow ?? null,
      releaseDate: m?.releaseDate ?? null,
      inputModalities: m?.inputModalities ?? [],
    };
  });
  return { ok: true, sectors: s.sectors, sector, rows, rankedAt: ranking.data.rankedAt, sources: s.sources };
}
