/** Explains how to turn on LLM Stats data when the key is missing or refused. */
export function KeyNotice({ message, needsKey }: { message: string; needsKey: boolean }) {
  if (!needsKey) {
    return (
      <div className="notice" role="status">
        <strong>Benchmark data could not be loaded.</strong>
        <p>{message}</p>
      </div>
    );
  }
  return (
    <div className="notice" role="status">
      <strong>Benchmarks need a free LLM Stats key.</strong>
      <p>
        Create one at{" "}
        <a href="https://llm-stats.com/developer" target="_blank" rel="noopener noreferrer">
          llm-stats.com/developer
        </a>{" "}
        and set <code>LLM_STATS_API_KEY</code> in <code>.env.local</code> or in Vercel, then restart.
      </p>
    </div>
  );
}
