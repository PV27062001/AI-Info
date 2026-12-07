/** News types shared by the server loader (news.ts) and client components. */

export type NewsKind = "model" | "lab" | "research" | "community";

export type NewsItem = {
  id: string;
  kind: NewsKind;
  source: string;
  title: string;
  url: string;
  summary: string;
  published: string | null;
  author: string | null;
  /** Keyword match on launch / record / breakthrough wording. */
  highlight: boolean;
  points?: number;
  comments?: number;
  discussionUrl?: string;
  modelKey?: string;
};

/** Short labels for chips and badges. */
export const KIND_LABELS: Record<NewsKind, string> = {
  model: "Models",
  lab: "Labs",
  research: "Papers",
  community: "HN",
};

/** The list rows carry no summary; the reader page loads the full item. */
export type NewsRow = Omit<NewsItem, "summary" | "author" | "comments" | "discussionUrl">;

export function toRow({ summary: _s, author: _a, comments: _c, discussionUrl: _d, ...row }: NewsItem): NewsRow {
  return row;
}
