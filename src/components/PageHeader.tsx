import Link from "next/link";
import type { SourceStatus } from "@/lib/http";
import { LocalTime } from "./LocalTime";
import { RefreshButton } from "./RefreshButton";

type Props = {
  title: string;
  /** When the data on screen was taken. */
  asOf?: string | null;
  asOfLabel?: string;
  refresh?: boolean;
  back?: { href: string; label: string };
  sources?: SourceStatus[];
};

/** Title row with the data's age and Refresh; failing sources show as one line underneath. */
export function PageHeader({ title, asOf, asOfLabel = "Data", refresh = false, back, sources = [] }: Props) {
  const down = sources.filter((s) => !s.ok);
  return (
    <header className="page-head">
      {back && (
        <Link href={back.href} className="back">
          ‹ {back.label}
        </Link>
      )}
      <div className="page-title">
        <h1>{title}</h1>
        {(asOf || refresh) && (
          <span className="status">
            {asOf && (
              <>
                {asOfLabel} <LocalTime iso={asOf} />
              </>
            )}
            {asOf && refresh && " · "}
            {refresh && <RefreshButton />}
          </span>
        )}
      </div>
      {down.length > 0 && (
        <p className="alert small" role="status">
          Not loading: {down.map((s) => s.name).join(", ")}. {down[0].message}
        </p>
      )}
    </header>
  );
}
