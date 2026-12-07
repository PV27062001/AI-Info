import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { getCatalog, toCard } from "@/lib/catalog";
import { getSnapshotTime } from "@/lib/llmstats";
import { ModelsView } from "./ModelsView";

export const metadata: Metadata = { title: "Models" };
export const revalidate = 86400;

export default async function ModelsPage() {
  const catalog = await getCatalog();
  // With a key set, a failed LLM Stats load must not be stored as the page (it would hide benchmarks for a day).
  const ls = catalog.sources.find((s) => s.name === "LLM Stats");
  if (process.env.LLM_STATS_API_KEY && ls && !ls.ok) throw new Error(ls.message ?? "LLM Stats could not be loaded.");
  const asOf = catalog.hasBenchmarks ? await getSnapshotTime() : null;
  // Without a key LLM Stats is expected to be missing, so only warn about it when a key is set.
  const sources = process.env.LLM_STATS_API_KEY ? catalog.sources : catalog.sources.filter((s) => s.name !== "LLM Stats");
  return (
    <>
      <PageHeader title="Models" asOf={asOf} refresh sources={sources} />
      {catalog.models.length ? (
        <ModelsView models={catalog.models.map(toCard)} />
      ) : (
        <div className="notice">No model source answered. Check the connection and reload.</div>
      )}
    </>
  );
}
