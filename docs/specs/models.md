# Models

Files: `src/app/models/{page.tsx,ModelsView.tsx,[...key]/page.tsx}`, `src/lib/catalog.ts`, `src/lib/openrouter.ts`.

## Catalog

One list from LLM Stats (when the key is set) merged with OpenRouter. An OpenRouter entry is attached to an LLM Stats model when the id tail (`google/gemini-4-neon` → `gemini4neon`) or the name matches. Unmatched OpenRouter models are listed on their own. The `key` in `/models/<key>` is the LLM Stats id, or the OpenRouter id (which has a slash) for OpenRouter-only models; an OpenRouter id also resolves to its merged LLM Stats model.

## List

- Shows every model (about 730 with the key, about 460 without), newest first.
- Search by name, company or id. Quick chips: All, Open weights, Free, Vision, Benchmarked (shown when LLM Stats data is present).
- Filters sheet: sort (newest, A–Z, cheapest, context), context window, company, input type.
- Row: name, Open/Closed badge, company, context, price in / out (left out when unknown), release date. No description in the list.

## Model page

- Badges: licence label (Open source / Open weights / Proprietary), commercial-use terms (only for open-weight models), company and release date, retirement date if OpenRouter lists one.
- A one- or two-sentence lead (up to about 240 characters; `splitLead` in `src/lib/text.ts`), then a facts grid: open source, open weights, context, price, input types, tool calling, JSON output. Unknown values are left out instead of shown as dashes.
- Folded sections: About this model (the rest of the description as two-sentence paragraphs, `Prose` component; `backtick` names shown as code), Benchmarks (all scores grouped by category, with verified / self-reported / reported and rank), Providers & pricing (per provider, with speed and latency), More facts (licence, family, type, parameters, training tokens, max output, knowledge cutoff, output types, vision, reasoning, streaming, OpenAI-compatible, API parameters), Links (API docs, paper, weights, code, Hugging Face, LLM Stats, OpenRouter).
- LLM Stats `inference` flags are used only when `inference.available` is true.
- Opening an LLM Stats model the first time after a refresh costs one call; below the quota floor the page shows the summary and a notice.
