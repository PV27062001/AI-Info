"use server";

import { createHmac, timingSafeEqual } from "node:crypto";
import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import {
  CALLS_PER_REFRESH,
  LLM_STATS_TAG,
  QUOTA_FLOOR,
  type Quota,
  forgetRecentCalls,
  getQuota,
  getSnapshotTime,
  hasLlmStatsKey,
  listModels,
} from "@/lib/llmstats";

/**
 * The only way LLM Stats data is re-fetched. Guarded three ways, all on the server:
 * passcode (REFRESH_PASSCODE, remembered in an http-only cookie), a one-hour cooldown,
 * and a quota check that keeps QUOTA_FLOOR calls in reserve.
 */

const COOKIE = "ap_refresh";
const COOKIE_DAYS = 90;
const COOLDOWN_MS = 60 * 60 * 1000;
const WRONG_PASSCODE_DELAY_MS = 1500;

export type RefreshInfo = {
  hasKey: boolean;
  configured: boolean;
  unlocked: boolean;
  snapshotAt: string | null;
  nextAllowedAt: string | null;
  quota: Quota | null;
  callsPerRefresh: number;
};

export type RefreshResult = { ok: boolean; message: string; needPasscode?: boolean; info: RefreshInfo };

function tokenFor(passcode: string): Buffer {
  return createHmac("sha256", passcode).update("ai-pulse-refresh-v1").digest();
}

function matches(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

async function isUnlocked(): Promise<boolean> {
  const passcode = process.env.REFRESH_PASSCODE;
  const cookie = (await cookies()).get(COOKIE)?.value;
  if (!passcode || !cookie || !/^[0-9a-f]{64}$/.test(cookie)) return false;
  return matches(Buffer.from(cookie, "hex"), tokenFor(passcode));
}

/** Whether the snapshot is in place; a missing or failed snapshot skips the cooldown so it can be filled. */
async function snapshotHealthy(): Promise<boolean> {
  return (await listModels()).ok;
}

async function info(): Promise<RefreshInfo> {
  const hasKey = hasLlmStatsKey();
  const [unlocked, healthy, quota] = await Promise.all([isUnlocked(), hasKey ? snapshotHealthy() : false, getQuota()]);
  const snapshotAt = healthy ? await getSnapshotTime() : null;
  const next = snapshotAt ? Date.parse(snapshotAt) + COOLDOWN_MS : 0;
  return {
    hasKey,
    configured: Boolean(process.env.REFRESH_PASSCODE),
    unlocked,
    snapshotAt,
    nextAllowedAt: next > Date.now() ? new Date(next).toISOString() : null,
    quota,
    callsPerRefresh: CALLS_PER_REFRESH,
  };
}

export async function getRefreshInfo(): Promise<RefreshInfo> {
  return info();
}

export async function refreshData(passcode: string | null): Promise<RefreshResult> {
  const expected = process.env.REFRESH_PASSCODE;
  if (!hasLlmStatsKey()) {
    return { ok: false, message: "LLM_STATS_API_KEY is not set on the server.", info: await info() };
  }
  if (!expected) {
    return { ok: false, message: "Refresh is off: set REFRESH_PASSCODE on the server.", info: await info() };
  }

  if (!(await isUnlocked())) {
    if (!passcode) return { ok: false, needPasscode: true, message: "Enter the passcode.", info: await info() };
    if (!matches(tokenFor(passcode), tokenFor(expected))) {
      await new Promise((r) => setTimeout(r, WRONG_PASSCODE_DELAY_MS));
      return { ok: false, needPasscode: true, message: "Wrong passcode.", info: await info() };
    }
    (await cookies()).set(COOKIE, tokenFor(expected).toString("hex"), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: COOKIE_DAYS * 86400,
    });
  }

  const current = await info();
  if (current.nextAllowedAt) {
    return { ok: false, message: "The data was refreshed less than an hour ago.", info: current };
  }
  if (current.quota && current.quota.remaining < CALLS_PER_REFRESH + QUOTA_FLOOR) {
    return { ok: false, message: `Only ${current.quota.remaining} calls left today. Try after the daily reset.`, info: current };
  }

  forgetRecentCalls();
  updateTag(LLM_STATS_TAG);
  return { ok: true, message: "Refreshing. New data loads in a few seconds.", info: { ...current, snapshotAt: null } };
}
