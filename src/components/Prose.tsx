import { paragraphs } from "@/lib/text";

/** Text with `backtick` spans shown as code. Everything else stays plain text (never HTML). */
export function Inline({ text }: { text: string }) {
  const parts = text.split("`");
  // An odd count of backticks leaves the last one unmatched; show it as plain text.
  if (parts.length % 2 === 0) return <>{text}</>;
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</>;
}

/** Long text as short paragraphs (two sentences each) at a readable line length. */
export function Prose({ text, per = 2 }: { text: string; per?: number }) {
  return (
    <div className="prose">
      {paragraphs(text, per).map((p, i) => (
        <p key={i}>
          <Inline text={p} />
        </p>
      ))}
    </div>
  );
}
