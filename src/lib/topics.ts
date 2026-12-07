/**
 * Every topic in the app. The tab bar is built from this list, so a new topic is one entry
 * here plus its route folder under src/app. The bar fits up to five tabs on a phone.
 */
export type TopicIcon = "trophy" | "book" | "news";

export type Topic = { href: string; title: string; icon: TopicIcon };

export const TOPICS: Topic[] = [
  { href: "/benchmarks", title: "Benchmarks", icon: "trophy" },
  { href: "/models", title: "Models", icon: "book" },
  { href: "/news", title: "News", icon: "news" },
];
