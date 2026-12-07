import type { Metadata } from "next";
import { BenchmarksScreen } from "../Screen";

export const revalidate = 86400;

// Sector pages render on first visit (one LLM Stats call), then stay cached until Refresh.
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ sector: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sector } = await params;
  return { title: `Benchmarks · ${sector.replace(/_/g, " ")}` };
}

export default async function SectorPage({ params }: Props) {
  const { sector } = await params;
  return <BenchmarksScreen sectorId={decodeURIComponent(sector)} />;
}
