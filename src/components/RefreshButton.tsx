"use client";

import { useState, useTransition } from "react";
import { type RefreshInfo, getRefreshInfo, refreshData } from "@/app/actions";
import { LocalTime } from "./LocalTime";
import { Sheet } from "./Sheet";

/** "Refresh" link in the page header; opens a sheet with snapshot age, quota and the passcode. */
export function RefreshButton() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<RefreshInfo | null>(null);
  const [passcode, setPasscode] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const openSheet = () => {
    setOpen(true);
    setMessage(null);
    start(async () => setInfo(await getRefreshInfo()));
  };

  const refresh = () =>
    start(async () => {
      const res = await refreshData(passcode || null);
      setInfo(res.info);
      setMessage({ ok: res.ok, text: res.message });
      // updateTag inside the action already sends the re-rendered page back; no router.refresh() needed.
      if (res.ok) setPasscode("");
    });

  const q = info?.quota;
  const blocked = Boolean(info && (!info.hasKey || !info.configured || info.nextAllowedAt));

  return (
    <>
      <button type="button" className="link-btn" onClick={openSheet}>
        Refresh
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Refresh benchmark data"
        footer={
          <button type="button" className="btn primary block" disabled={pending || !info || blocked} onClick={refresh}>
            {pending ? "Working…" : "Refresh now"}
          </button>
        }
      >
        {!info ? (
          <p className="muted">Checking…</p>
        ) : (
          <div className="stack">
            <p>
              {info.snapshotAt ? (
                <>
                  Data from <LocalTime iso={info.snapshotAt} /> (<LocalTime iso={info.snapshotAt} mode="ago" /> ago).
                </>
              ) : (
                "No benchmark data loaded yet."
              )}
            </p>
            {q && (
              <div className="field">
                <span className="label">
                  Quota today: {q.remaining} of {q.limit} calls left
                </span>
                <div className="meter" aria-hidden="true">
                  <i style={{ width: `${q.limit ? Math.min(100, (q.used / q.limit) * 100) : 0}%` }} />
                </div>
              </div>
            )}
            <p className="muted small">
              A refresh uses {info.callsPerRefresh} calls. After it, each sector or model page uses 1 the first time
              you open it.
            </p>
            {!info.unlocked && info.configured && (
              <label className="field">
                <span className="label">Passcode (asked once on this device)</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && passcode) refresh();
                  }}
                />
              </label>
            )}
            {!info.hasKey && <p className="alert">LLM_STATS_API_KEY is not set on the server.</p>}
            {info.hasKey && !info.configured && <p className="alert">Refresh is off until REFRESH_PASSCODE is set on the server.</p>}
            {info.nextAllowedAt && (
              <p className="muted small">
                Next refresh allowed at <LocalTime iso={info.nextAllowedAt} />.
              </p>
            )}
            {message && (
              <p className={message.ok ? "ok-text" : "alert"} role="status">
                {message.text}
              </p>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
