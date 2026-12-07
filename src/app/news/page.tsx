import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { getNews } from "@/lib/news";
import { toRow } from "@/lib/news-kinds";
import { NewsView } from "./NewsView";

export const metadata: Metadata = { title: "News" };
export const revalidate = 3600;

export default async function NewsPage() {
  const news = await getNews();
  return (
    <>
      <PageHeader title="News" asOf={news.generatedAt} asOfLabel="Updated" sources={news.sources} />
      <NewsView items={news.items.map(toRow)} />
    </>
  );
}
