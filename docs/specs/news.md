# News

Files: `src/app/news/{page.tsx,NewsView.tsx,[id]/page.tsx}`, `src/lib/news.ts`, `src/lib/feed.ts`, `src/lib/news-kinds.ts`.

## Sources (last 30 days)

| Kind (chip) | Source | Notes |
|---|---|---|
| Models | LLM Stats `/updates` (snapshot), OpenRouter models created in the window | OpenRouter items skipped when LLM Stats already lists the name |
| Labs | OpenAI, Google DeepMind, Hugging Face RSS | |
| Papers | arXiv API, cs.AI + cs.CL + cs.LG | 15 newest |
| HN | Hacker News (Algolia): "LLM", "AI model", "OpenAI", "Anthropic", "Gemini"; stories from the last 7 days with more than 40 points | window rounded to the hour |

Items are de-duplicated by URL (id = first 12 hex of its SHA-1) and sorted newest first. A source that fails is named in one line under the title; the rest still show.

## List

Chips (All, Models, Labs, Papers, HN) and a headline search. Row: title, one tag (HN points, "model", "launch" for launch/record wording, or "paper"), source and age. No summary in the list.

## Reader (`/news/<id>`)

Title, kind, source, author, date, points and comments; the item's text as plain text in two-sentence paragraphs (`Prose`; feed HTML is stripped, never rendered); buttons for the original, the HN discussion and the model page; up to 4 more items from the same source.
