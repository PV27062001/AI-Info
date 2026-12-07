import { type Fetched, getJson } from "./http";

/** OpenRouter's public model list (no key): descriptions, pricing, context, modalities, open-weight flag. */

export type OrModel = {
  id: string;
  canonical_slug?: string;
  name: string;
  created: number;
  description?: string;
  context_length?: number | null;
  hugging_face_id?: string | null;
  is_open_weight?: boolean | null;
  knowledge_cutoff?: string | null;
  architecture?: { input_modalities?: string[]; output_modalities?: string[]; tokenizer?: string | null } | null;
  pricing?: { prompt?: string; completion?: string } | null;
  top_provider?: { context_length?: number | null; max_completion_tokens?: number | null; is_moderated?: boolean } | null;
  supported_parameters?: string[] | null;
  reasoning?: { mandatory?: boolean; supported_efforts?: string[] } | null;
  expiration_date?: string | null;
};

const URL_MODELS = "https://openrouter.ai/api/v1/models";
/** Once a day: the list changes slowly and is about 1 MB. */
export const OPENROUTER_TTL = 86_400;

export async function listOpenRouterModels(): Promise<Fetched<OrModel[]>> {
  const res = await getJson<{ data: OrModel[] }>(URL_MODELS, { label: "OpenRouter", revalidate: OPENROUTER_TTL });
  return res.ok ? { ok: true, data: res.data.data ?? [] } : res;
}

/** OpenRouter prices are USD per token as strings; negative means "varies" (router models). */
export function perMillion(price: string | undefined): number | null {
  if (price == null || price === "") return null;
  const n = Number(price);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 1e6 * 1000) / 1000;
}

/** "Google: Gemini 4 Neon" -> { org: "Google", name: "Gemini 4 Neon" } */
export function splitName(m: OrModel): { org: string; name: string } {
  const i = m.name.indexOf(": ");
  if (i > 0) return { org: m.name.slice(0, i), name: m.name.slice(i + 2) };
  const prefix = m.id.split("/")[0] ?? "";
  return { org: prefix.charAt(0).toUpperCase() + prefix.slice(1), name: m.name };
}

export function openRouterPage(m: OrModel): string {
  return `https://openrouter.ai/${m.id}`;
}
