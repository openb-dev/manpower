/** Indian financial year (1 Apr – 31 Mar), labelled as YYYY-YY e.g. 2025-26 */

export type FinancialYear = string; // "2025-26"

const FY_RE = /^(\d{4})-(\d{2})$/;

export function isFinancialYear(value: unknown): value is FinancialYear {
  if (typeof value !== "string" || !FY_RE.test(value)) return false;
  const m = value.match(FY_RE);
  if (!m) return false;
  const start = Number(m[1]);
  const end = Number(m[2]);
  return end === (start + 1) % 100;
}

/** FY that contains the given date (default today). */
export function currentFinancialYear(now = new Date()): FinancialYear {
  const y = now.getFullYear();
  const month = now.getMonth(); // 0 = Jan
  const startYear = month >= 3 ? y : y - 1; // Apr (3) or later → this calendar year
  return formatFinancialYear(startYear);
}

export function formatFinancialYear(startYear: number): FinancialYear {
  const end = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${end}`;
}

export function financialYearStartYear(fy: FinancialYear): number {
  return Number(fy.slice(0, 4));
}

/** Inclusive list of FYs around the current one (office picker). */
export function financialYearOptions(around = currentFinancialYear(), before = 4, after = 1): FinancialYear[] {
  const start = financialYearStartYear(around);
  const out: FinancialYear[] = [];
  for (let y = start - before; y <= start + after; y++) {
    out.push(formatFinancialYear(y));
  }
  return out.reverse(); // newest first
}

export function financialYearLabel(fy: FinancialYear): string {
  return `FY ${fy}`;
}

export function financialYearRangeLabel(fy: FinancialYear): string {
  const start = financialYearStartYear(fy);
  return `1 Apr ${start} – 31 Mar ${start + 1}`;
}

/** Inclusive calendar bounds for an FY (local dates: 1 Apr … 31 Mar). */
export function financialYearBounds(fy: FinancialYear): { start: Date; end: Date } {
  const startYear = financialYearStartYear(fy);
  return {
    start: new Date(startYear, 3, 1),
    end: new Date(startYear + 1, 2, 31),
  };
}

/** FY that contains the given date. */
export function financialYearFromDate(date: Date): FinancialYear {
  return currentFinancialYear(date);
}

/** FY for a month key `YYYY-MM` (Apr–Mar rule). */
export function financialYearFromMonthKey(monthKey: string): FinancialYear {
  const m = String(monthKey || "").match(/^(\d{4})-(\d{2})$/);
  if (!m) return currentFinancialYear();
  const year = Number(m[1]);
  const month = Number(m[2]); // 1–12
  if (!year || month < 1 || month > 12) return currentFinancialYear();
  return financialYearFromDate(new Date(year, month - 1, 1));
}

/** Twelve month keys Apr…Mar for the given FY, e.g. 2025-04 … 2026-03. */
export function monthKeysInFinancialYear(fy: FinancialYear): string[] {
  const startYear = financialYearStartYear(fy);
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(startYear, 3 + i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}

/** Valid open FY from query/body, else current FY. */
export function resolveFinancialYear(value: unknown): FinancialYear {
  return isFinancialYear(value) ? value : currentFinancialYear();
}

export function withFinancialYear(href: string, fy: FinancialYear | null | undefined): string {
  if (!fy || !isFinancialYear(fy)) return href;
  const join = href.includes("?") ? "&" : "?";
  if (/[?&]fy=/.test(href)) {
    return href.replace(/([?&]fy=)[^&]*/, `$1${encodeURIComponent(fy)}`);
  }
  return `${href}${join}fy=${encodeURIComponent(fy)}`;
}

export function workIndexFyStorageKey(companySlug: string) {
  return `work-index-fy:${companySlug}`;
}
