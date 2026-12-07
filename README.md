# AI Pulse

Phone-first dashboard: which AI model is best for coding, math, vision and more (live from [LLM Stats](https://llm-stats.com)), what each model is (open or not, price, context, abilities), and AI news from labs, arXiv and Hacker News.

Spec: [docs/SPEC.md](docs/SPEC.md)

## Run locally

```bash
npm ci                 # .npmrc disables install scripts
cp .env.example .env.local   # then fill in the two values
npm run build && npm start   # http://localhost:3000
```

`npm run dev` also works but uses much more memory.

## Environment

| Variable | Where to get it |
|---|---|
| `LLM_STATS_API_KEY` | free key at https://llm-stats.com/developer (250 calls a day) |
| `REFRESH_PASSCODE` | any long random string you choose; the Refresh button asks for it once per device |

Set both in Vercel (Project → Settings → Environment Variables) as well. Both are server-only.

## Quota

LLM Stats data is fetched once and kept until you tap **Refresh** (passcode, at most once an hour). A refresh costs 5 calls, and each sector or model page costs 1 the first time it is opened afterwards. Browsing costs nothing. Server logs print one `[llm-stats] call …` line per real call.

## Adding a topic

Add an entry to `src/lib/topics.ts` and a route folder under `src/app`. The tab bar fits up to five.
