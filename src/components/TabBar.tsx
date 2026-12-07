"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { TopicIcon } from "@/lib/topics";
import { TOPICS } from "@/lib/topics";

const ICONS: Record<TopicIcon, React.ReactNode> = {
  trophy: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />,
  book: <path d="M5 4h11l3 3v13H5zM8 10h8M8 14h8M8 18h5" />,
  news: <path d="M4 5h16v14H4zM8 9h8M8 13h8M8 17h4" />,
};

/** Bottom bar on phones, top bar on wide screens (see .tabbar in globals.css). */
export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Sections">
      <div className="tabbar-inner">
        <span className="brand">AI Pulse</span>
        {TOPICS.map((t) => {
          const active = path === t.href || path.startsWith(`${t.href}/`);
          return (
            <Link key={t.href} href={t.href} className="tab" aria-current={active ? "page" : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {ICONS[t.icon]}
              </svg>
              <span>{t.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
