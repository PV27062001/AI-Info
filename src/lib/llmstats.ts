import { unstable_cache } from "next/cache";
import { type Fetched, USER_AGENT, failure, unreachable } from "./http";

/**
 * Client for the LLM Stats API (https://llm-stats.com/developer). Needs LLM_STATS_API_KEY.
 *
 * Quota rule (free plan: 250 data responses a day): nothing here refreshes on a timer.
 * Every response is kept in Next's Data Cache under the `llm-stats` tag until the Refresh
 * action clears that tag (see src/app/actions.ts). Only a cache miss costs a call.
 */

export type LsOrg = { id: string; name: string };

export type LsProvider = {
  provider_id: string;
  provider_name: string;
  input_price_per_m: number | null;
  output_price_per_m: number | null;
  throughput_tps: number | null;
  latency_s: number | null;
  status?: string;
};

export type LsInference = {
  available: boolean;
  openai_compatible?: boolean | null;
  supports_streaming?: boolean | null;
  supports_tools?: boolean | null;
  supports_vision?: boolean | null;
  docs_url?: string | null;
};

export type LsModel = {
  id: string;
  name: string;
  description?: string | null;
  organization?: LsOrg | null;
  family?: LsOrg | null;
  license?: { id: string; name: string; allow_commercial?: boolean | null; open_source?: boolean | null } | null;
  open_weight?: boolean | null;
  model_type?: string | null;
  modalities?: string[] | null;
  context_window?: number | null;
  param_count?: number | null;
  training_tokens?: number | null;
  knowledge_cutoff?: string | null;
  release_date?: string | null;
  providers?: LsProvider[] | null;
  top_scores?: Record<string, number> | null;
  inference?: LsInference | null;
  url?: string;
};

export type LsScore = {
  benchmark_id: string;
  benchmark_name: string;
  category?: string | null;
  description?: string | null;
  score: number;
  normalized_score?: number | null;
  max_score?: number | null;
  is_self_reported?: boolean;
  verified_by_llmstats?: boolean;
  rank?: number | null;
  source_url?: string | null;
};

export type LsModelDetail = LsModel & {
  scores?: LsScore[] | null;
  sources?: { api_ref?: string | null; paper?: string | null; weights?: string | null; repo?: string | null } | null;
};

export type LsBenchmark = {
  id: string;
  name: string;
  description?: string | null;
  categories?: string[] | null;
  modality?: string | null;
  model_count?: number | null;
};

export type LsUpdate = {
  id: string;
  name: string;
  organization?: LsOrg | null;
  model_type?: string | null;
  modalities?: string[] | null;
  context_window?: number | null;
  release_date?: string | null;
  open_weight?: boolean | null;
  added_at: string;
  url?: string;
};

export type Quota = { used: number; limit: number; remaining: number; resetAt: string | null };

export const LLM_STATS_TAG = "llm-stats";
export const LLM_STATS_HOME = "https://llm-stats.com";
/** Calls one full refresh makes: 3 model-list pages, benchmarks, updates. */
export const CALLS_PER_REFRESH = 5;
/** Model pages stop calling when fewer than this many calls are left today. */
export const QUOTA_FLOOR = 25;

const BASE = (process.env.LLM_STATS_BASE_URL || "https://api.llm-stats.com/stats/v1").replace(/\/+$/, "");
const LABEL = "LLM Stats";
const MAX_MODEL_PAGES = 3;

export function hasLlmStatsKey(): boolean {
  return Boolean(process.env.LLM_STATS_API_KEY);
}

function urlFor(path: string, params: Record<string, string | number | undefined> = {}): string {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  return url.toString();
}

/** Thrown inside the cache callback so a failure is never stored; caught again in `call`. */
class CallFailed extends Error {
  constructor(readonly result: Fetched<never>) {
    super(result.ok ? "" : result.message);
  }
}

async function request<T>(url: string, key: string): Promise<T> {
  // One line per real (quota-counted) call, so server logs show exactly where the quota went.
  console.info(`[llm-stats] call ${new URL(url).pathname.replace(/^\/stats\/v1/, "")}${new URL(url).search}`);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    throw new CallFailed(unreachable(LABEL, err));
  }
  if (!res.ok) throw new CallFailed(failure(LABEL, res.status));
  return (await res.json()) as T;
}

// One in-flight request per URL per server process, so two pages rendering at once share a call.
const inflight = new Map<string, Promise<unknown>>();
const INFLIGHT_GRACE_MS = 30_000;

/** Called by Refresh before the tag is cleared, so the re-render cannot reuse a call from just before. */
export function forgetRecentCalls(): void {
  inflight.clear();
}

/** Runs only on a cache miss. With guardQuota it first checks the free /account endpoint and refuses below QUOTA_FLOOR. */
async function load<T>(url: string, guardQuota: boolean): Promise<T> {
  const key = process.env.LLM_STATS_API_KEY!;
  if (guardQuota) {
    const quota = await readQuota(key);
    if (quota && quota.remaining < QUOTA_FLOOR) {
      throw new CallFailed({
        ok: false,
        reason: "quota",
        message: `Only ${quota.remaining} LLM Stats calls left today; this loads again after the daily reset.`,
      });
    }
  }
  return request<T>(url, key);
}

/**
 * Cached call. The response stays in the Data Cache until the `llm-stats` tag is cleared.
 *
 * unstable_cache keys entries on the callback's source text plus keyParts. A bound function's source
 * text is always "function () { [native code] }", so the key depends only on the URL and survives
 * code changes and redeploys; an inline arrow would re-fetch everything after every build.
 */
async function call<T>(path: string, params: Record<string, string | number | undefined>, guardQuota = false): Promise<Fetched<T>> {
  if (!process.env.LLM_STATS_API_KEY) {
    return { ok: false, reason: "no-key", message: "Add a free LLM_STATS_API_KEY to load benchmark data." };
  }
  const url = urlFor(path, params);
  const cached = unstable_cache(load.bind(null, url, guardQuota) as () => Promise<T>, ["llm-stats", url], {
    tags: [LLM_STATS_TAG],
  });
  let pending = inflight.get(url) as Promise<T> | undefined;
  if (!pending) {
    pending = cached();
    inflight.set(url, pending);
    // Keep a settled call for a short while: unstable_cache stores its result a moment after returning,
    // and a render landing in that gap (e.g. tab prefetch right after Refresh) would otherwise call again.
    pending.then(
      () => setTimeout(() => inflight.delete(url), INFLIGHT_GRACE_MS),
      () => inflight.delete(url),
    );
  }
  try {
    return { ok: true, data: await pending };
  } catch (err) {
    if (err instanceof CallFailed && !err.result.ok) return err.result;
    console.error(`[llm-stats] unexpected error for ${new URL(url).pathname}:`, err instanceof Error ? err.message : err);
    return { ok: false, reason: "error", message: `${LABEL} sent an unexpected response.` };
  }
}

export async function listModels(): Promise<Fetched<LsModel[]>> {
  const all: LsModel[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_MODEL_PAGES; page++) {
    const res = await call<{ models: LsModel[]; next_cursor?: string | null }>("/models", { limit: 200, cursor });
    if (!res.ok) return page === 0 ? res : { ok: true, data: all };
    all.push(...(res.data.models ?? []));
    cursor = res.data.next_cursor ?? undefined;
    if (!cursor) break;
  }
  return { ok: true, data: all };
}

/** Full model record. Costs one call the first time after each refresh, and never below QUOTA_FLOOR. */
export function getModel(id: string): Promise<Fetched<LsModelDetail>> {
  return call<LsModelDetail>(`/models/${encodeURIComponent(id)}`, {}, true);
}

export type LsRanked = {
  rank: number;
  model_id: string;
  model_name: string;
  organization: string;
  score: number;
  /** TrueSkill mu - 3 sigma: the ranking value. Higher is better. */
  conservative_rating: number;
  open_weight: boolean;
  min_input_price: number | null;
  benchmarks_evaluated: number;
};

/**
 * Top 50 models in one category, ranked by LLM Stats' TrueSkill rating across that category's benchmarks.
 * One call the first time a sector is viewed after a refresh; never below QUOTA_FLOOR.
 */
export async function getRanking(category: string): Promise<Fetched<{ rankedAt: string | null; models: LsRanked[] }>> {
  const res = await call<{ ranked_at?: string; models: LsRanked[] }>("/rankings", { category, limit: 50 }, true);
  return res.ok ? { ok: true, data: { rankedAt: res.data.ranked_at ?? null, models: res.data.models ?? [] } } : res;
}

export async function listBenchmarks(): Promise<Fetched<LsBenchmark[]>> {
  const res = await call<{ benchmarks: LsBenchmark[] }>("/benchmarks", {});
  return res.ok ? { ok: true, data: res.data.benchmarks ?? [] } : res;
}

export async function listUpdates(): Promise<Fetched<LsUpdate[]>> {
  const res = await call<{ models: LsUpdate[] }>("/updates", { days: 30, limit: 100 });
  return res.ok ? { ok: true, data: res.data.models ?? [] } : res;
}

/** When the current snapshot was taken. Cached under the same tag, so it resets with each refresh. */
async function now(): Promise<string> {
  return new Date().toISOString();
}

// Bound for a stable cache key; see `call`.
export const getSnapshotTime = unstable_cache(now.bind(null), ["llm-stats-snapshot-time"], { tags: [LLM_STATS_TAG] });

/** Today's quota from /account, which LLM Stats does not count toward the quota. Never cached. */
async function readQuota(key: string): Promise<Quota | null> {
  try {
    const res = await fetch(urlFor("/account"), {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { usage?: { used?: number; limit?: number; remaining?: number; reset_at?: number } };
    const u = body.usage ?? {};
    if (typeof u.remaining !== "number") return null;
    return {
      used: u.used ?? 0,
      limit: u.limit ?? 0,
      remaining: u.remaining,
      resetAt: u.reset_at ? new Date(u.reset_at * 1000).toISOString() : null,
    };
  } catch {
    return null;
  }
}

export function getQuota(): Promise<Quota | null> {
  const key = process.env.LLM_STATS_API_KEY;
  return key ? readQuota(key) : Promise.resolve(null);
}

/** Cheapest provider price per million tokens (3:1 input:output mix), preferring providers that list both prices. */
export function cheapestProvider(providers: LsProvider[] | null | undefined): LsProvider | null {
  const priced = (providers ?? []).filter((p) => p.input_price_per_m != null && p.output_price_per_m != null);
  if (!priced.length) return null;
  return priced.reduce((a, b) =>
    a.input_price_per_m! * 3 + a.output_price_per_m! <= b.input_price_per_m! * 3 + b.output_price_per_m! ? a : b,
  );
}
