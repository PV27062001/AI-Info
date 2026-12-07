# Benchmarks

Files: `src/app/benchmarks/{page.tsx,[sector]/page.tsx,Screen.tsx,BenchmarksView.tsx}`, `src/lib/sectors.ts`, `src/lib/sector-shared.ts`.

## Behaviour

- `/benchmarks` shows Coding; `/benchmarks/<id>` shows any other sector. Each sector page renders on first visit and stays cached until Refresh.
- Sectors are the category ids present in LLM Stats `top_scores` (46 at last count). Aliases fold together: `coding`→`code`, `agentic`→`agents`, `image`→`vision`.
- Chips: Coding, Math, Vision, Reasoning, Agents, Long context, plus the current sector if it is another one, plus "More ▾", which opens a sheet with every sector and its model count.
- One line under the chips describes the sector; tapping it lists up to 8 of its benchmarks (by number of models evaluated).
- The list is LLM Stats' top 50 for the sector from `/rankings`, ordered by rank (TrueSkill conservative rating, higher is better). It is joined with the catalog for company name, prices, context, release date and input types.
- Row: rank, name, rating; then company, "open" (open weights), price in / out per 1M tokens, context; a bar showing the model's place between the 50th and the 1st.
- Picks over the filtered list: Top (best rank), Value (rating per blended dollar, 3:1 input:output), Open (best-ranked open-weight model).
- Search (name or company) plus a Filters sheet: sort (rank, value, cheapest, newest), max input price, context window, licence, company, input type, release window. The Filters button shows the number of active filters; the sheet's button shows the live match count.

## Not used

`top_scores` is never used for ordering; it is a model's best raw score per category on mixed scales.
