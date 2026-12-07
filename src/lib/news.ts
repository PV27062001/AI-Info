import { createHash } from "node:crypto";
import { parseFeed, safeUrl, toPlainText } from "./feed";
import { type Fetched, type SourceStatus, getJson, getText } from "./http";
import { LLM_STATS_HOME, hasLlmStatsKey, listUpdates } from "./llmstats";
import type { NewsItem, NewsKind } from "./news-kinds";
import { listOpenRouterModels, openRouterPage, splitName } from "./openrouter";

/** Free feeds refresh hourly. LLM Stats updates come from the refresh-only snapshot (see llmstats.ts). */
export const NEWS_TTL = 3600;
const WINDOW_DAYS = 30;
const SUMMARY_MAX = 4000;
const PAPERS_MAX = 15;

const HIGHLIGHT = /\b(introduc(e|es|ing)|launch(es|ed|ing)?|releas(e|es|ed|ing)|unveil(s|ed)?|announc(e|es|ed|ing)|breakthrough|state[- ]of[- ]the[- ]art|sota|record|new model|open[- ]sourc(e|es|ed|ing)|open[- ]weights?)\b/i;

type Feed = { name: string; kind: NewsKind; url: string; home: string };

const FEEDS: Feed[] = [
  { name: "OpenAI", kind: "lab", url: "https://openai.com/news/rss.xml", home: "https://openai.com/news" },
  { name: "Google DeepMind", kind: "lab", url: "https://deepmind.google/blog/rss.xml", home: "https://deepmind.google/discover/blog" },
  { name: "Hugging Face", kind: "lab", url: "https://huggingface.co/blog/feed.xml", home: "https://huggingface.co/blog" },
  {
    name: "arXiv",
    kind: "research",
    url: `https://export.arxiv.org/api/query?search_query=cat:cs.AI+OR+cat:cs.CL+OR+cat:cs.LG&sortBy=submittedDate&sortOrder=descending&max_results=${PAPERS_MAX}`,
    home: "https://arxiv.org/list/cs.AI/recent",
  },
];

export function newsId(url: string): string {
  return createHash("sha1").update(url).digest("hex").slice(0, 12);
}

function item(fields: Omit<NewsItem, "id" | "highlight">): NewsItem {
  const summary = fields.summary.length > SUMMARY_MAX ? `${fields.summary.slice(0, SUMMARY_MAX).trimEnd()}…` : fields.summary;
  return { ...fields, summary, id: newsId(fields.url), highlight: HIGHLIGHT.test(fields.title) };
}

async function fromFeed(feed: Feed): Promise<Fetched<NewsItem[]>> {
  const res = await getText(feed.url, { label: feed.name, revalidate: NEWS_TTL });
  if (!res.ok) return res;
  const entries = parseFeed(res.data);
  if (!entries.length) return { ok: false, reason: "error", message: `${feed.name} feed had no readable entries.` };
  return {
    ok: true,
    data: entries.map((e) =>
      item({ kind: feed.kind, source: feed.name, title: e.title, url: e.url, summary: e.summary, published: e.published, author: e.author }),
    ),
  };
}

type HnHit = { objectID: string; title: string | null; url: string | null; author: string; points: number | null; num_comments: number | null; created_at: string; story_text?: string | null };

async function fromHackerNews(): Promise<Fetched<NewsItem[]>> {
  // Round the window start to the hour so the request URL, and so its cache entry, stays the same all hour.
  const hour = Math.floor(Date.now() / 3_600_000) * 3600;
  const since = hour - 7 * 86400;
  const queries = ["LLM", "AI model", "OpenAI", "Anthropic", "Gemini"];
  const results = await Promise.all(
    queries.map((q) =>
      getJson<{ hits: HnHit[] }>(
        `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&numericFilters=created_at_i>${since},points>40&hitsPerPage=30`,
        { label: "Hacker News", revalidate: NEWS_TTL },
      ),
    ),
  );
  const ok = results.filter((r) => r.ok);
  if (!ok.length) return results[0] as Fetched<never>;
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const r of ok) {
    for (const h of r.data.hits) {
      const discussionUrl = `https://news.ycombinator.com/item?id=${h.objectID}`;
      const url = safeUrl(h.url) ?? discussionUrl;
      if (!h.title || seen.has(url)) continue;
      seen.add(url);
      items.push(
        item({
          kind: "community",
          source: "Hacker News",
          title: h.title,
          url,
          summary: toPlainText(h.story_text ?? ""),
          published: h.created_at,
          author: h.author,
          points: h.points ?? undefined,
          comments: h.num_comments ?? undefined,
          discussionUrl,
        }),
      );
    }
  }
  return { ok: true, data: items };
}

async function fromNewModels(): Promise<{ items: NewsItem[]; sources: SourceStatus[] }> {
  const cutoff = Date.now() - WINDOW_DAYS * 86400_000;
  const [lsRes, orRes] = await Promise.all([listUpdates(), listOpenRouterModels()]);
  const items: NewsItem[] = [];
  const names = new Set<string>();
  if (lsRes.ok) {
    for (const m of lsRes.data) {
      names.add(m.name.toLowerCase());
      const facts = [
        m.organization?.name,
        m.model_type,
        m.open_weight ? "open weights" : "proprietary",
        m.context_window ? `${Math.round(m.context_window / 1000)}K context` : null,
        m.modalities?.length ? `modalities: ${m.modalities.join(", ")}` : null,
      ].filter(Boolean);
      items.push(
        item({
          kind: "model",
          source: "LLM Stats",
          title: `${m.name} added`,
          url: m.url || `${LLM_STATS_HOME}/models/${m.id}`,
          summary: facts.join(" · "),
          published: m.added_at,
          author: m.organization?.name ?? null,
          modelKey: m.id,
        }),
      );
    }
  }
  if (orRes.ok) {
    for (const m of orRes.data) {
      if (m.created * 1000 < cutoff) continue;
      const { org, name } = splitName(m);
      if (names.has(name.toLowerCase())) continue;
      items.push(
        item({
          kind: "model",
          source: "OpenRouter",
          title: `${org}: ${name} now available`,
          url: openRouterPage(m),
          summary: toPlainText(m.description ?? ""),
          published: new Date(m.created * 1000).toISOString(),
          author: org,
          modelKey: m.id,
        }),
      );
    }
  }
  const sources: SourceStatus[] = [
    { name: "OpenRouter", url: "https://openrouter.ai/models", ok: orRes.ok, message: orRes.ok ? undefined : orRes.message },
  ];
  if (hasLlmStatsKey()) {
    sources.push({ name: "LLM Stats", url: LLM_STATS_HOME, ok: lsRes.ok, message: lsRes.ok ? undefined : lsRes.message });
  }
  return { items, sources };
}

export type NewsFeed = { items: NewsItem[]; sources: SourceStatus[]; generatedAt: string };

export async function getNews(): Promise<NewsFeed> {
  const [feeds, hn, models] = await Promise.all([Promise.all(FEEDS.map(fromFeed)), fromHackerNews(), fromNewModels()]);
  const items: NewsItem[] = [...models.items];
  const sources: SourceStatus[] = [...models.sources];
  FEEDS.forEach((f, i) => {
    const r = feeds[i];
    sources.push({ name: f.name, url: f.home, ok: r.ok, message: r.ok ? undefined : r.message });
    if (r.ok) items.push(...r.data);
  });
  sources.push({ name: "Hacker News", url: "https://news.ycombinator.com", ok: hn.ok, message: hn.ok ? undefined : hn.message });
  if (hn.ok) items.push(...hn.data);

  const cutoff = Date.now() - WINDOW_DAYS * 86400_000;
  const unique = new Map<string, NewsItem>();
  for (const it of items) {
    if (it.published && Date.parse(it.published) < cutoff) continue;
    if (!unique.has(it.id)) unique.set(it.id, it);
  }
  const sorted = [...unique.values()].sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
  return { items: sorted, sources, generatedAt: new Date().toISOString() };
}
