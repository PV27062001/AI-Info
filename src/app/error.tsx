"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";

/** Shown when a data source fails on a page's first load. Nothing is cached, so trying again re-fetches. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="empty stack" style={{ alignItems: "center" }}>
      <h1>Couldn&apos;t load this page</h1>
      <p>The data source did not answer properly. This is usually brief.</p>
      {error.digest && <p className="small muted">Reference {error.digest}</p>}
      <button
        type="button"
        className="btn primary"
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Try again
      </button>
    </div>
  );
}
