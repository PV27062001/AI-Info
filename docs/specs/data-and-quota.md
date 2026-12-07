# Data and quota

Files: `src/lib/llmstats.ts`, `src/lib/http.ts`, `src/app/actions.ts`, `src/components/RefreshButton.tsx`.

## The rule

LLM Stats allows 250 data responses a day on the free plan. Its data changes slowly, so the app keeps one snapshot and re-fetches it only when someone with the passcode taps Refresh.

Every LLM Stats response is stored with `unstable_cache` under the tag `llm-stats`, with no expiry. Only a cache miss makes a call. Failed calls are thrown inside the cache callback, so a failure is never stored.

## What costs a call

| Event | Calls |
|---|---|
| Snapshot fill (after Refresh, or an empty cache on first deploy): 3 model-list pages, benchmark list, new-model updates | 5 |
| First view of a sector after a refresh (`/rankings?category=…&limit=50`) | 1 |
| First view of a model page after a refresh (`/models/{id}`) | 1 |
| Reading the quota (`/account`) | 0 (not counted by LLM Stats) |
| Any other page view, filter, sort or search | 0 |

Sector and model calls are refused when fewer than `QUOTA_FLOOR` (25) calls are left today; the page then shows what the snapshot has and a one-line notice.

Every real call is logged on the server as `[llm-stats] call /path?query` (no key in the line).

## Refresh

`refreshData` (server action) in order:
1. Key and `REFRESH_PASSCODE` must be set.
2. Unlock: valid `ap_refresh` cookie, or the passcode (constant-time compare, 1.5 s delay when wrong). A right passcode sets the cookie for 90 days.
3. Cooldown: refused within 1 hour of the snapshot time, unless the snapshot is missing or failing.
4. Quota: refused when fewer than 5 + 25 calls are left.
5. `updateTag("llm-stats")`; the current page re-renders and refills the snapshot.

Worst case with the 1-hour cooldown: 24 refreshes × 5 = 120 calls a day, plus sector and model pages, never below the 25-call floor.

## Failures

- A failed call is thrown inside the cache callback, so it is never stored, and returned to the page as `{ ok: false }`.
- Benchmarks, Models and model pages throw when LLM Stats is configured but failed (not for a missing key, and not for the quota floor). ISR keeps the last good page; a first load shows `src/app/error.tsx`.
- Finished calls stay in an in-process map for 30 s (`INFLIGHT_GRACE_MS`) so a render landing before `unstable_cache` has stored the result does not call again. Refresh empties the map (`forgetRecentCalls`) before `updateTag`.
- The Refresh action does not call `router.refresh()`: `updateTag` inside the action already returns the re-rendered page, and a second render would race the first.

## Cache keys

`unstable_cache` keys on `cb.toString()` plus `keyParts`. The callbacks are bound (`load.bind(null, url, guard)`, `now.bind(null)`), whose source text is the constant `function () { [native code] }`, so the key is effectively the URL. An inline arrow would change with every build and re-fetch everything after each deploy (measured: 6 calls per build before the change, 0 after).

## Free sources

OpenRouter (daily) and the news feeds (hourly) use `fetch` with `next.revalidate`. Next caches only HTTP 200 responses, so failures retry on the next render. The Hacker News query rounds its time window to the hour so its URL, and so its cache entry, is stable for that hour.

## Links and prefetch

Links to model, sector and news pages use `prefetch={false}`. Next prefetches links in view in production, which would render, and pay for, every listed model and sector.
