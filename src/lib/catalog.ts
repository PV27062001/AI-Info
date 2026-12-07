import type { SourceStatus } from "./http";
import { LLM_STATS_HOME, type LsModel, cheapestProvider, hasLlmStatsKey, listModels } from "./llmstats";
import { type OrModel, listOpenRouterModels, perMillion, splitName } from "./openrouter";

/**
 * One merged model list from LLM Stats (benchmarks, licence, params) and OpenRouter (free metadata).
 * Each model has a stable `key` used in /models/<key> URLs.
 */
export type CatalogModel = {
  key: string;
  name: string;
  organization: string;
  description: string;
  openWeight: boolean | null;
  openSource: boolean | null;
  license: string | null;
  releaseDate: string | null;
  contextWindow: number | null;
  inputModalities: string[];
  outputModalities: string[];
  inputPrice: number | null;
  outputPrice: number | null;
  topScores: Record<string, number>;
  ls: LsModel | null;
  or: OrModel | null;
};

/** The part of CatalogModel sent to list screens: no raw source records and no description. */
export type CatalogCard = Omit<CatalogModel, "ls" | "or" | "description">;

export function toCard({ ls: _ls, or: _or, description: _d, ...card }: CatalogModel): CatalogCard {
  return card;
}

const KNOWN_MODALITIES = ["text", "image", "audio", "video", "file"];

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function modalitiesOf(list: string[] | null | undefined): string[] {
  const found = new Set<string>();
  for (const m of list ?? []) {
    for (const token of m.toLowerCase().split(/[^a-z]+/)) if (KNOWN_MODALITIES.includes(token)) found.add(token);
  }
  return KNOWN_MODALITIES.filter((m) => found.has(m));
}

function isoFromUnix(seconds: number | undefined): string | null {
  return seconds ? new Date(seconds * 1000).toISOString().slice(0, 10) : null;
}

function fromOpenRouter(or: OrModel): CatalogModel {
  const { org, name } = splitName(or);
  return {
    key: or.id,
    name,
    organization: org,
    description: or.description ?? "",
    openWeight: or.is_open_weight ?? (or.hugging_face_id ? true : null),
    openSource: null,
    license: null,
    releaseDate: isoFromUnix(or.created),
    contextWindow: or.context_length ?? or.top_provider?.context_length ?? null,
    inputModalities: modalitiesOf(or.architecture?.input_modalities),
    outputModalities: modalitiesOf(or.architecture?.output_modalities),
    inputPrice: perMillion(or.pricing?.prompt),
    outputPrice: perMillion(or.pricing?.completion),
    topScores: {},
    ls: null,
    or,
  };
}

function fromLlmStats(ls: LsModel, or: OrModel | null): CatalogModel {
  const base = or ? fromOpenRouter(or) : null;
  const cheapest = cheapestProvider(ls.providers);
  const lsInputs = modalitiesOf(ls.modalities);
  return {
    key: ls.id,
    name: ls.name,
    organization: ls.organization?.name ?? base?.organization ?? "Unknown",
    description: ls.description || base?.description || "",
    openWeight: ls.open_weight ?? base?.openWeight ?? null,
    openSource: ls.license?.open_source ?? null,
    license: ls.license?.name ?? null,
    releaseDate: ls.release_date ?? base?.releaseDate ?? null,
    contextWindow: ls.context_window ?? base?.contextWindow ?? null,
    inputModalities: base?.inputModalities.length ? base.inputModalities : lsInputs,
    outputModalities: base?.outputModalities.length ? base.outputModalities : ["text"],
    inputPrice: cheapest?.input_price_per_m ?? base?.inputPrice ?? null,
    outputPrice: cheapest?.output_price_per_m ?? base?.outputPrice ?? null,
    topScores: ls.top_scores ?? {},
    ls,
    or,
  };
}

export type Catalog = { models: CatalogModel[]; sources: SourceStatus[]; hasBenchmarks: boolean };

export async function getCatalog(): Promise<Catalog> {
  const [lsRes, orRes] = await Promise.all([listModels(), listOpenRouterModels()]);
  const orModels = orRes.ok ? orRes.data : [];
  const sources: SourceStatus[] = [
    {
      name: "LLM Stats",
      url: LLM_STATS_HOME,
      ok: lsRes.ok,
      message: lsRes.ok ? undefined : lsRes.message,
    },
    { name: "OpenRouter", url: "https://openrouter.ai/models", ok: orRes.ok, message: orRes.ok ? undefined : orRes.message },
  ];

  // Match OpenRouter entries to LLM Stats ids by slug tail ("google/gemini-4-neon" -> "gemini4neon") or by name.
  const orByKey = new Map<string, OrModel>();
  for (const m of orModels) {
    const tail = m.id.split("/").pop() ?? m.id;
    for (const k of [normalise(tail.replace(/:.*$/, "")), normalise(splitName(m).name)]) {
      if (k && !orByKey.has(k)) orByKey.set(k, m);
    }
  }

  const models: CatalogModel[] = [];
  const usedOr = new Set<string>();
  if (lsRes.ok) {
    for (const ls of lsRes.data) {
      const or = orByKey.get(normalise(ls.id)) ?? orByKey.get(normalise(ls.name)) ?? null;
      if (or) usedOr.add(or.id);
      models.push(fromLlmStats(ls, or));
    }
  }
  for (const or of orModels) if (!usedOr.has(or.id)) models.push(fromOpenRouter(or));

  models.sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "") || a.name.localeCompare(b.name));
  return { models, sources, hasBenchmarks: lsRes.ok && hasLlmStatsKey() };
}

export async function findModel(key: string): Promise<{ model: CatalogModel | null; catalog: Catalog }> {
  const catalog = await getCatalog();
  // OpenRouter ids also resolve when that model was merged under its LLM Stats id.
  const model = catalog.models.find((m) => m.key === key) ?? catalog.models.find((m) => m.or?.id === key) ?? null;
  return { model, catalog };
}
