/** Sector values shared by server code (sectors.ts) and client components. */
export const DEFAULT_SECTOR = "code";

/** /benchmarks shows the default sector; every other sector has its own cached page. */
export function sectorHref(id: string): string {
  return id === DEFAULT_SECTOR ? "/benchmarks" : `/benchmarks/${id}`;
}
