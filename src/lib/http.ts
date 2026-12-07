/** Server-side only: these helpers read secrets from process.env. */

/** Result of a call to an external source. Pages render a notice instead of crashing when ok is false. */
export type Fetched<T> =
  | { ok: true; data: T }
  | { ok: false; reason: FailReason; message: string };

export type FailReason = "no-key" | "auth" | "quota" | "error";

/** Status of one source; pages show only the ones that failed. */
export type SourceStatus = { name: string; url: string; ok: boolean; message?: string };

export const USER_AGENT = "AI-Pulse/0.1 (personal AI dashboard)";

export function failure(label: string, status: number): Fetched<never> {
  if (status === 429) {
    return { ok: false, reason: "quota", message: `${label}: daily quota or rate limit reached. Try again later.` };
  }
  if (status === 401 || status === 403) {
    return { ok: false, reason: "auth", message: `${label} refused the request (HTTP ${status}).` };
  }
  return { ok: false, reason: "error", message: `${label} returned HTTP ${status}.` };
}

export function unreachable(label: string, err: unknown): Fetched<never> {
  const why = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "could not be reached";
  return { ok: false, reason: "error", message: `${label} ${why}.` };
}

type GetOptions = { label: string; revalidate: number; timeoutMs?: number };

/** Free, keyless sources: cached by Next's Data Cache for `revalidate` seconds. Only HTTP 200 is cached. */
async function get(url: string, opts: GetOptions, accept: string): Promise<Fetched<Response>> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: accept },
      next: { revalidate: opts.revalidate },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 12_000),
    });
    return res.ok ? { ok: true, data: res } : failure(opts.label, res.status);
  } catch (err) {
    return unreachable(opts.label, err);
  }
}

export async function getJson<T>(url: string, opts: GetOptions): Promise<Fetched<T>> {
  const res = await get(url, opts, "application/json");
  if (!res.ok) return res;
  try {
    return { ok: true, data: (await res.data.json()) as T };
  } catch {
    return { ok: false, reason: "error", message: `${opts.label} sent a response that is not valid JSON.` };
  }
}

export async function getText(url: string, opts: GetOptions): Promise<Fetched<string>> {
  const res = await get(url, opts, "application/rss+xml, application/atom+xml, application/xml, text/xml");
  if (!res.ok) return res;
  return { ok: true, data: await res.data.text() };
}
