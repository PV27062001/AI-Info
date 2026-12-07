/**
 * Turns long plain-text descriptions (model blurbs, feed summaries) into short readable pieces.
 * A sentence ends at . ! or ? followed by a space and a capital, digit, quote, bracket or backtick,
 * so "Fable 5.2" or "$0.20" never split.
 */

const SENTENCE_END = /(?<=[.!?])\s+(?=[A-Z0-9(“"'`[])/;

export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .split(SENTENCE_END)
    .filter(Boolean);
}

/** Paragraphs of at most `per` sentences; existing line breaks also start a paragraph. */
export function paragraphs(text: string, per = 3): string[] {
  const out: string[] = [];
  for (const block of text.split(/\n+/)) {
    const s = sentences(block);
    for (let i = 0; i < s.length; i += per) out.push(s.slice(i, i + per).join(" "));
  }
  return out;
}

/** First sentence(s) up to about `max` characters as a lead; the remainder is returned separately. */
export function splitLead(text: string, max = 240): { lead: string; rest: string } {
  const s = sentences(text);
  if (!s.length) return { lead: "", rest: "" };
  let n = 1;
  let len = s[0].length;
  while (n < s.length && len + s[n].length + 1 <= max) len += s[n++].length + 1;
  return { lead: s.slice(0, n).join(" "), rest: s.slice(n).join(" ") };
}
