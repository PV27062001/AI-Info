import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Inline, Prose } from "@/components/Prose";
import { findModel } from "@/lib/catalog";
import * as fmt from "@/lib/format";
import { LLM_STATS_HOME, type LsModelDetail, type LsScore, getModel } from "@/lib/llmstats";
import { openRouterPage } from "@/lib/openrouter";
import { paragraphs, splitLead } from "@/lib/text";

export const revalidate = 86400;

export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ key: string[] }> };

function keyOf(segments: string[]): string {
  return segments.map((s) => decodeURIComponent(s)).join("/");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { model } = await findModel(keyOf((await params).key));
  return { title: model ? model.name : "Model not found" };
}

const yes = (v: boolean | null | undefined) => (v == null ? "—" : v ? "Yes" : "No");

export default async function ModelPage({ params }: Props) {
  const { model: m } = await findModel(keyOf((await params).key));
  if (!m) notFound();

  // One LLM Stats call the first time this model is opened after a refresh; cached after that.
  const detailRes = m.ls ? await getModel(m.ls.id) : null;
  // Network or server errors are not stored as the page; the quota-floor case renders the summary instead.
  if (detailRes && !detailRes.ok && detailRes.reason === "error") throw new Error(detailRes.message);
  const detail: LsModelDetail | null = detailRes?.ok ? detailRes.data : null;
  const ls = detail ?? m.ls;
  const or = m.or;

  const scores = detail?.scores ?? [];
  const groups = new Map<string, LsScore[]>();
  for (const s of [...scores].sort((a, b) => a.benchmark_name.localeCompare(b.benchmark_name))) {
    const g = s.category ?? "Other";
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  const providers = (ls?.providers ?? []).filter((p) => p.input_price_per_m != null || p.output_price_per_m != null);
  // The inference block describes LLM Stats' own gateway; its flags say nothing about the model when it is not served there.
  const inf = ls?.inference?.available ? ls.inference : null;
  const apiParams = or?.supported_parameters ?? [];
  const tools = inf?.supports_tools ?? (apiParams.length ? apiParams.includes("tools") : null);
  const json = apiParams.length ? apiParams.includes("structured_outputs") || apiParams.includes("response_format") : null;
  const vision = inf?.supports_vision ?? (m.inputModalities.length ? m.inputModalities.includes("image") : null);
  const reasoning = or ? Boolean(or.reasoning || apiParams.includes("reasoning")) : null;

  const links: { label: string; href: string }[] = [];
  const add = (label: string, href: string | null | undefined) => {
    if (href && /^https?:\/\//.test(href)) links.push({ label, href });
  };
  add("API docs", inf?.docs_url ?? detail?.sources?.api_ref);
  add("Paper", detail?.sources?.paper);
  add("Weights", detail?.sources?.weights);
  add("Code", detail?.sources?.repo);
  if (or?.hugging_face_id) add("Hugging Face", `https://huggingface.co/${or.hugging_face_id}`);
  if (m.ls) add("LLM Stats", ls?.url || `${LLM_STATS_HOME}/models/${m.ls.id}`);
  if (or) add("OpenRouter", openRouterPage(or));

  const topScores = Object.entries(m.topScores);
  // A short lead up top; the full description is folded below the facts.
  const { lead, rest } = splitLead(m.description);
  const restParas = rest ? paragraphs(rest, 2).length : 0;

  return (
    <article className="stack">
      <PageHeader title={m.name} back={{ href: "/models", label: "Models" }} />
      <div className="badges" style={{ marginTop: -6 }}>
        <span className={`badge ${m.openWeight ? "open-badge" : ""}`}>{fmt.licenceLabel(m)}</span>
        {/* Commercial terms only matter for downloadable weights; API models follow the provider's terms. */}
        {m.openWeight && ls?.license?.allow_commercial != null && (
          <span className={`badge ${ls.license.allow_commercial ? "" : "warn"}`}>
            {ls.license.allow_commercial ? "Commercial use OK" : "No commercial use"}
          </span>
        )}
        <span className="badge">
          {m.organization}
          {m.releaseDate ? ` · ${fmt.date(m.releaseDate)}` : ""}
        </span>
        {or?.expiration_date && <span className="badge warn">Retiring {fmt.date(or.expiration_date)}</span>}
      </div>

      {lead && (
        <p className="lead">
          <Inline text={lead} />
        </p>
      )}
      {detailRes && !detailRes.ok && <p className="alert small">{detailRes.message}</p>}

      <dl className="facts">
        <Fact label="Open source" value={yes(m.openSource)} />
        <Fact label="Open weights" value={yes(m.openWeight)} />
        <Fact label="Context" value={fmt.tokens(m.contextWindow)} />
        <Fact label="Price in / out (1M)" value={m.inputPrice == null && m.outputPrice == null ? "—" : `${fmt.price(m.inputPrice)} / ${fmt.price(m.outputPrice)}`} />
        <Fact label="Input" value={m.inputModalities.join(", ") || "—"} />
        <Fact label="Tool calling" value={yes(tools)} />
        <Fact label="JSON output" value={yes(json)} />
      </dl>

      {rest && (
        <details className="fold">
          <summary>
            About this model <span>{restParas} more {restParas === 1 ? "paragraph" : "paragraphs"}</span>
          </summary>
          <div className="fold-body fold-prose">
            <Prose text={rest} />
          </div>
        </details>
      )}

      {(scores.length > 0 || topScores.length > 0) && (
        <details className="fold">
          <summary>
            Benchmarks <span>{scores.length ? `${scores.length} scores` : "best score per sector"}</span>
          </summary>
          <div className="fold-body">
            {scores.length > 0
              ? [...groups].map(([group, list]) => (
                  <div key={group}>
                    <div className="group-title">{group.replace(/_/g, " ")}</div>
                    {list.map((s) => (
                      <div key={s.benchmark_id} className="kv">
                        <span>
                          {s.benchmark_name}
                          <span className="sub">
                            {s.verified_by_llmstats ? "verified" : s.is_self_reported ? "self-reported" : "reported"}
                            {s.rank ? ` · rank #${s.rank}` : ""}
                          </span>
                        </span>
                        <span>{fmt.score(s.score)}</span>
                      </div>
                    ))}
                  </div>
                ))
              : topScores.map(([k, v]) => (
                  <div key={k} className="kv">
                    <span>{k.replace(/_/g, " ")}</span>
                    <span>{fmt.score(v)}</span>
                  </div>
                ))}
          </div>
        </details>
      )}

      {providers.length > 0 && (
        <details className="fold">
          <summary>
            Providers &amp; pricing <span>{providers.length}</span>
          </summary>
          <div className="fold-body">
            {providers.map((p) => (
              <div key={p.provider_id} className="kv">
                <span>
                  {p.provider_name}
                  <span className="sub">
                    {[p.throughput_tps ? `${Math.round(p.throughput_tps)} tok/s` : null, p.latency_s ? `${p.latency_s.toFixed(2)} s latency` : null]
                      .filter(Boolean)
                      .join(" · ") || "speed not reported"}
                  </span>
                </span>
                <span>
                  {fmt.price(p.input_price_per_m)} / {fmt.price(p.output_price_per_m)}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}

      <details className="fold">
        <summary>
          More facts <span>params, cutoff</span>
        </summary>
        <div className="fold-body">
          <Kv k="Licence" v={m.license ?? "—"} />
          <Kv k="Family" v={ls?.family?.name ?? "—"} />
          <Kv k="Type" v={ls?.model_type ?? "—"} />
          <Kv k="Parameters" v={fmt.count(ls?.param_count)} />
          <Kv k="Training tokens" v={fmt.count(ls?.training_tokens)} />
          <Kv k="Max output" v={fmt.tokens(or?.top_provider?.max_completion_tokens)} />
          <Kv k="Knowledge cutoff" v={fmt.date(ls?.knowledge_cutoff ?? or?.knowledge_cutoff)} />
          <Kv k="Output" v={m.outputModalities.join(", ") || "—"} />
          <Kv k="Vision" v={yes(vision)} />
          <Kv k="Reasoning mode" v={yes(reasoning)} />
          <Kv k="Streaming" v={yes(inf?.supports_streaming)} />
          <Kv k="OpenAI-compatible API" v={yes(inf?.openai_compatible)} />
          {apiParams.length > 0 && <Kv k="API parameters" v={apiParams.join(", ")} wrap />}
        </div>
      </details>

      {links.length > 0 && (
        <details className="fold">
          <summary>
            Links <span>{links.map((l) => l.label).slice(0, 2).join(", ")}</span>
          </summary>
          <div className="fold-body links">
            {links.map((l) => (
              <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer">
                {l.label} ↗
              </a>
            ))}
          </div>
        </details>
      )}
    </article>
  );
}

/** Unknown values are left out of the summary grid rather than shown as dashes. */
function Fact({ label, value }: { label: string; value: string }) {
  if (/^[—\s/·]*$/.test(value)) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Kv({ k, v, wrap = false }: { k: string; v: string; wrap?: boolean }) {
  if (v === "—") return null;
  return (
    <div className="kv" style={wrap ? { flexDirection: "column", gap: 4 } : undefined}>
      <span className="muted">{k}</span>
      <span style={wrap ? { textAlign: "left", fontWeight: 400, flex: "initial" } : undefined}>{v}</span>
    </div>
  );
}
