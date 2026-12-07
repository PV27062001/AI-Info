import type { Metadata, Viewport } from "next";
import { TabBar } from "@/components/TabBar";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Pulse", template: "%s · AI Pulse" },
  description: "Which AI model is best for the job, what each model is, and what just shipped.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#15171d" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TabBar />
        <main className="container">{children}</main>
        <footer className="container site-foot">
          Data by{" "}
          <a href="https://llm-stats.com" target="_blank" rel="noopener noreferrer">
            LLM Stats
          </a>{" "}
          ·{" "}
          <a href="https://openrouter.ai/models" target="_blank" rel="noopener noreferrer">
            OpenRouter
          </a>
        </footer>
      </body>
    </html>
  );
}
