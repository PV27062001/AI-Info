import { notFound } from "next/navigation";
import { KeyNotice } from "@/components/KeyNotice";
import { PageHeader } from "@/components/PageHeader";
import { getSnapshotTime } from "@/lib/llmstats";
import { getBoard } from "@/lib/sectors";
import { BenchmarksView } from "./BenchmarksView";

/** Shared by /benchmarks (Coding) and /benchmarks/<sector>. */
export async function BenchmarksScreen({ sectorId }: { sectorId: string }) {
  const board = await getBoard(sectorId);
  if (!board) notFound();
  // A failed load must not be stored as the page: throwing keeps the last good page (or shows error.tsx).
  if (!board.ok && !board.needsKey) throw new Error(board.message);
  const asOf = board.ok ? await getSnapshotTime() : null;
  // Without a key the notice below says everything; Refresh and the source line would repeat it.
  const sources = board.ok ? board.sources : board.sources.filter((s) => s.name !== "LLM Stats");
  return (
    <>
      <PageHeader title="Benchmarks" asOf={asOf} refresh={board.ok} sources={sources} />
      {board.ok ? (
        <BenchmarksView sectors={board.sectors} sector={board.sector} rows={board.rows} />
      ) : (
        <KeyNotice message={board.message} needsKey={board.needsKey} />
      )}
    </>
  );
}
