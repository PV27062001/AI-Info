/**
 * Minimal RSS 2.0 / Atom parser. Output is plain text only: feed HTML is stripped, never rendered,
 * so a hostile feed cannot inject markup or scripts into the app.
 */

export type FeedEntry = { title: string; url: string; summary: string; published: string | null; author: string | null };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

function unwrapCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

/** HTML or XML fragment -> readable plain text with paragraph breaks kept. */
export function toPlainText(fragment: string): string {
  let s = unwrapCdata(fragment);
  // Feeds often entity-encode their HTML once; decode it first so the tags can be stripped.
  if (/&lt;\/?[a-z]/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<(script|style|iframe|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(s)
    .replace(/[ \t\f\v ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tag(block: string, names: string[]): string | null {
  for (const name of names) {
    const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
    if (m && m[1].trim()) return m[1];
  }
  return null;
}

function atomLink(block: string): string | null {
  const links = [...block.matchAll(/<link\b([^>]*?)\/?>/gi)].map((m) => m[1]);
  const attr = (a: string, n: string) => a.match(new RegExp(`\\b${n}\\s*=\\s*["']([^"']+)["']`, "i"))?.[1] ?? null;
  const alt = links.find((a) => (attr(a, "rel") ?? "alternate") === "alternate" && attr(a, "href"));
  return alt ? attr(alt, "href") : null;
}

function toIso(date: string | null): string | null {
  if (!date) return null;
  const t = Date.parse(toPlainText(date));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

export function safeUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(decodeEntities(unwrapCdata(raw).trim()));
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export function parseFeed(xml: string): FeedEntry[] {
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>|<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  const out: FeedEntry[] = [];
  for (const block of blocks) {
    const title = toPlainText(tag(block, ["title"]) ?? "");
    const rssLink = tag(block, ["link"]);
    const url = safeUrl(rssLink && !rssLink.includes("<") ? rssLink : atomLink(block)) ?? safeUrl(tag(block, ["guid", "id"]));
    if (!title || !url) continue;
    out.push({
      title,
      url,
      summary: toPlainText(tag(block, ["content:encoded", "description", "summary", "content"]) ?? ""),
      published: toIso(tag(block, ["pubDate", "published", "updated", "dc:date"])),
      author: tag(block, ["dc:creator", "name", "author"]) ? toPlainText(tag(block, ["dc:creator", "name", "author"])!) : null,
    });
  }
  return out;
}
