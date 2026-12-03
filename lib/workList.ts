import { withFinancialYear, type FinancialYear } from "@/lib/financialYear";

export const WORK_LIST_TRACKS = ["manpower", "construction", "supply"] as const;

export type WorkListTrack = (typeof WORK_LIST_TRACKS)[number];

/** CRM contractType codes for each Work Index track */
export const WORK_LIST_TRACK_CONTRACT_TYPE: Record<WorkListTrack, "A" | "B" | "C"> = {
  manpower: "A",
  construction: "B",
  supply: "C",
};

export function isWorkListTrack(value: unknown): value is WorkListTrack {
  return value === "manpower" || value === "construction" || value === "supply";
}

export function workListTrackLabel(track: WorkListTrack) {
  if (track === "manpower") return "Manpower";
  if (track === "construction") return "Construction";
  return "Supply";
}

export function workListTrackContractType(track: WorkListTrack) {
  return WORK_LIST_TRACK_CONTRACT_TYPE[track];
}

export function workListTrackFromContractType(type: string | null | undefined): WorkListTrack | null {
  if (type === "A") return "manpower";
  if (type === "B") return "construction";
  if (type === "C") return "supply";
  return null;
}

export function workKindLabel(type?: string | null) {
  if (type === "B") return "B · Construction";
  if (type === "C") return "C · Supply";
  return "A · Manpower";
}

export function workListTrackNote(track: WorkListTrack) {
  return `${workListTrackLabel(track)} — Work Register, Progress Report and Expenditure. Shows only ${workListTrackLabel(track)} works.`;
}

/** Main items after opening Manpower / Construction / Supply */
export function workListTrackItems(
  companySlug: string,
  track: WorkListTrack,
  fy?: FinancialYear | null,
) {
  const base = `/${companySlug}/work-list/${track}`;
  const label = workListTrackLabel(track);
  return [
    {
      id: "register",
      label: "Work Register",
      note: `Show ${label} works with box system (add new from Work Index → all categories)`,
      href: withFinancialYear(`/${companySlug}/crm?track=${track}`, fy),
    },
    {
      id: "progress",
      label: "Work Progress Report",
      note: `Show ${label} works with box system`,
      href: withFinancialYear(`/${companySlug}/progress?track=${track}`, fy),
    },
    {
      id: "expenditure",
      label: "Work Expenditure",
      note: `Show ${label} works with box system`,
      href: withFinancialYear(`${base}/expenditure`, fy),
    },
  ] as const;
}

/**
 * Sub-items under Work Expenditure — client flowchart order:
 * 1 Items Purchase · 2 Labour attendance · 3 Labour Payment · 4 individual ledger
 * 5 Office Administration · 6 individual payment received & expenses · 7 Total Expenditure
 */
export function workListExpenditureItems(
  companySlug: string,
  track: WorkListTrack,
  fy?: FinancialYear | null,
) {
  const base = `/${companySlug}/work-list/${track}/expenditure`;
  const q = `track=${track}&from=work-list`;
  const label = workListTrackLabel(track);
  return [
    {
      id: "purchase",
      label: "1. Items Purchase",
      note: `Item, qty, shop, bill — ${label} works only`,
      href: withFinancialYear(`${base}/purchase`, fy),
    },
    {
      id: "attendance",
      label: "2. Labour Attendance",
      note: `Attendance — ${label} works only`,
      href: withFinancialYear(`${base}/attendance`, fy),
    },
    {
      id: "labour-payment",
      label: "3. Labour Payment",
      note: `Billing & payments — ${label} works only`,
      href: withFinancialYear(`${base}/labour-payment`, fy),
    },
    {
      id: "individual-ledger",
      label: "4. Individual Ledger",
      note: `Person-wise ledger — ${label} works only`,
      href: withFinancialYear(`${base}/individual-ledger`, fy),
    },
    {
      id: "office-admin",
      label: "5. Office Administration",
      note: "Office admin costs (Petty Cash related)",
      href: withFinancialYear(`/${companySlug}/finance?${q}&focus=office`, fy),
    },
    {
      id: "individual-payment",
      label: "6. Individual Payment",
      note: "Individual payment — received & expenses",
      href: withFinancialYear(`/${companySlug}/finance?${q}&focus=individual`, fy),
    },
    {
      id: "total-expenditure",
      label: "7. Total Expenditure",
      note: "Combined expenditure / petty cash total",
      href: withFinancialYear(`/${companySlug}/finance?${q}&focus=petty`, fy),
    },
  ] as const;
}
