# AI Pulse: system spec

Phone-first web app with three tabs: which AI model is best for a kind of work (Benchmarks), what each model is (Models), and what just shipped (News). Next.js 16 App Router, TypeScript, no UI or data libraries. Hosted on Vercel.

Module specs: [benchmarks](specs/benchmarks.md) · [models](specs/models.md) · [news](specs/news.md) · [data and quota](specs/data-and-quota.md)

## Routes

| Route | What | Cached until |
|---|---|---|
| `/` | Redirects to `/benchmarks` (next.config.ts) | — |
| `/benchmarks` | Coding leaderboard (default sector) | Refresh (LLM Stats); 1 day for OpenRouter prices |
| `/benchmarks/[sector]` | Any other sector, rendered on first visit | same |
| `/models` | Every model, searchable | same |
| `/models/[...key]` | One model's profile; key is the LLM Stats id or the OpenRouter id | same |
| `/news` | Headlines from 7 sources, last 30 days | 1 hour |
| `/news/[id]` | In-app reader for one item | 1 hour |

## Data sources

| Source | Key | Used for | Refresh |
|---|---|---|---|
| LLM Stats API (`api.llm-stats.com/stats/v1`) | `LLM_STATS_API_KEY` | model list, rankings, benchmark list, model details, new-model updates | only on Refresh (see data-and-quota spec) |
| OpenRouter `/api/v1/models` | none | descriptions, prices, context, modalities, open-weight flag | daily |
| OpenAI, Google DeepMind, Hugging Face RSS | none | lab news | hourly |
| arXiv API (cs.AI, cs.CL, cs.LG) | none | 15 newest papers | hourly |
| Hacker News (Algolia) | none | AI stories with 40+ points this week | hourly |

LLM Stats terms on the free plan: 250 data responses a day, "Data by LLM Stats" credit required (footer), no redistribution.

## Environment variables (all server-only; set in `.env.local` and in Vercel)

| Variable | Required | Purpose |
|---|---|---|
| `LLM_STATS_API_KEY` | for Benchmarks and benchmark scores | LLM Stats API key |
| `REFRESH_PASSCODE` | for the Refresh button | passcode asked once per device |
| `LLM_STATS_BASE_URL` | no | API host override |

Without the key, Models and News still work from OpenRouter and the feeds; Benchmarks shows setup steps.

## Design

- Mobile first, one column up to 760px. Tab bar fixed to the bottom on phones (safe-area aware), top bar from 900px.
- Filters and sector lists open in a bottom sheet (`<dialog>`; side panel from 900px).
- Palette: graphite neutrals; ink for selected chips and primary buttons; cobalt only for links, the active tab and bars; green only for "open weights". Text contrast at least 4.5:1 in light and dark. Theme follows the phone.
- Tap targets at least 40px. No horizontal page scroll at 360px.
- Long text (model descriptions, feed summaries) shows as a short lead plus two-sentence paragraphs at about 65 characters per line, never as one block.
- Header status line shows when the data was taken; failing sources show as one line, working ones are not listed.

## Security

- API key and passcode are read on the server only; the passcode is compared in constant time and never sent to the browser. A wrong passcode is answered after 1.5 s.
- The unlock cookie (`ap_refresh`) is an HMAC of the passcode: httpOnly, SameSite=Strict, Secure in production, 90 days. Changing the passcode invalidates every cookie.
- Feed content is reduced to plain text before display; no third-party HTML is rendered. Links are limited to http(s).
- Headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`.
- `.npmrc` sets `ignore-scripts=true` and `save-exact=true`; dependencies are pinned, and versions newer than two weeks are overridden to older ones (package.json `overrides`).

## Files

```
src/app/layout.tsx            tab bar, footer credit
src/app/actions.ts            Refresh server actions (passcode, cooldown, quota, updateTag)
src/app/benchmarks/           page.tsx, [sector]/page.tsx, Screen.tsx, BenchmarksView.tsx
src/app/models/               page.tsx, ModelsView.tsx, [...key]/page.tsx
src/app/news/                 page.tsx, NewsView.tsx, [id]/page.tsx
src/components/               TabBar, PageHeader, RefreshButton, Sheet (+ Segmented), LocalTime, KeyNotice, Prose (+ Inline)
src/lib/llmstats.ts           LLM Stats client, cache and quota rules
src/lib/openrouter.ts         OpenRouter client
src/lib/catalog.ts            merged model list (LLM Stats + OpenRouter)
src/lib/sectors.ts            sectors and per-sector leaderboard
src/lib/sector-shared.ts      sector constants safe for client code
src/lib/news.ts, feed.ts      news aggregation, RSS/Atom parser
src/lib/news-kinds.ts         news types shared with client code
src/lib/http.ts, format.ts    fetch helpers, display formatting
src/lib/text.ts               sentence splitting, lead + paragraphs for long text
src/lib/topics.ts             tab list (add a topic here + a route folder)
```

## Decisions not to undo

- **LLM Stats never refreshes on a timer.** Only Refresh (or an empty cache) calls it. See data-and-quota spec.
- **Rank by `/rankings`, never by `top_scores`.** `top_scores` mixes scales (0–1 fractions next to raw values such as 813 or 3637), so sorting by it is wrong.
- **`prefetch={false}` on every link to a model, sector or news page.** Next prefetches links in view, and each prefetched model or sector page would spend a call. Measured: one screen-check run spent 19 calls before this, 0 after.
- **`unstable_cache` callbacks are bound functions.** The cache key includes the callback's source text; binding makes it a constant, so code changes and redeploys do not re-fetch the snapshot.
- **Inference flags only when `inference.available`.** They describe LLM Stats' gateway, not the model.
- **A failed LLM Stats load throws instead of rendering.** Otherwise the error page would be stored as the page for a day. ISR keeps serving the last good page; on a first load `src/app/error.tsx` offers "Try again".
- **Refresh clears the in-process call map before `updateTag`.** Finished calls are held for 30 s to cover the gap before `unstable_cache` has stored them; without the clear, the post-refresh render reused pre-refresh data.

## Open items

- Whether Vercel keeps the Data Cache across deployments is not yet confirmed. If not, each deploy refills once (5 calls). The header's Data time shows it.
- The quota-floor path (fewer than 25 calls left) has not been exercised against the live API.
- Phone safe-area insets cannot be emulated in headless Chrome; the tab bar uses `env(safe-area-inset-bottom)` and needs a check on a real phone.
- LLM Stats and OpenRouter entries are matched by id tail or name; a wrong match would show OpenRouter's description or price for a different model.
- `unstable_cache` is superseded by `"use cache"` in newer Next.js; moving needs `cacheComponents` and a re-check of the cache-key rule above.
- Self-hosted (`npm start`): after a server restart, an entry cleared by a Refresh before the restart was served again (seen for a sector ranking). No extra calls, but that sector can show pre-refresh data until the next Refresh. Vercel's Data Cache keeps tag state itself; not yet checked there.
- An "unexpected response" from LLM Stats was seen once during a refill under very low free memory; the cause was not captured. Such errors are now logged with their message (`[llm-stats] unexpected error …`).

## Verification (7 Dec 2026)

- `npm run build` passes.
- Screen check: 17 states × 360/390/430/1280 px × light/dark = 136 screenshots, 0 problems (overflow, tap targets under 40px, content under the tab bar, console and hydration errors). No-key states (sector page, Refresh sheet): 16 screenshots, 0 problems. Harness: `claude-workspace/ai-pulse/harness/screens.mjs`.
- Quota (read from `/account` before and after): full screen check 0 calls; repeated list views 0; one model page 1 the first time and 0 after; a second build after a code change 0; Refresh plus browsing every tab twice 6 (5 refresh + 1 Coding ranking), matching the server's call log line for line.
- Refresh: wrong passcode refused; right passcode refreshed; cooldown applied and passcode not asked again afterwards; cookie httpOnly, SameSite=Strict, 90 days. Harness: `claude-workspace/ai-pulse/harness/refresh-test.mjs`.
