import type { Metadata } from "next";
import { DEFAULT_SECTOR } from "@/lib/sector-shared";
import { BenchmarksScreen } from "./Screen";

export const metadata: Metadata = { title: "Benchmarks" };
// LLM Stats data only changes on Refresh; this re-render picks up the daily OpenRouter prices.
export const revalidate = 86400;

export default function BenchmarksPage() {
  return <BenchmarksScreen sectorId={DEFAULT_SECTOR} />;
}
