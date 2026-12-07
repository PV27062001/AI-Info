/** Display helpers shared by server and client components. Dates format in UTC so server and browser agree. */

export function price(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n === 0) return "Free";
  return n < 0.1 ? `$${n.toFixed(3)}` : `$${n.toFixed(2)}`;
}

export function tokens(n: number | null | undefined): string {
  if (!n) return "—";
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

export function count(n: number | null | undefined, unit = ""): string {
  if (!n) return "—";
  if (n >= 1e12) return `${+(n / 1e12).toFixed(1)}T${unit}`;
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)}B${unit}`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M${unit}`;
  return `${n}${unit}`;
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function date(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "—" : DATE.format(t);
}

/** Scores come on mixed scales (0–1, 0–100, raw counts); keep enough digits for each. */
export function score(n: number | null | undefined): string {
  if (n == null) return "—";
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString("en-US");
  if (Math.abs(n) < 10 && !Number.isInteger(n)) return n.toFixed(2);
  return n.toFixed(1);
}

/** Price for a 3:1 input:output token mix, per million tokens. */
export function blended(input: number | null, output: number | null): number | null {
  return input == null || output == null ? null : (input * 3 + output) / 4;
}

export function licenceLabel(m: { openWeight: boolean | null; openSource: boolean | null }): string {
  if (m.openSource) return "Open source";
  if (m.openWeight) return "Open weights";
  if (m.openWeight === false) return "Proprietary";
  return "Licence unknown";
}
