export const WORK_LIST_TRACKS = ["manpower", "construction", "supply"] as const;

export type WorkListTrack = (typeof WORK_LIST_TRACKS)[number];

export function isWorkListTrack(value: unknown): value is WorkListTrack {
  return value === "manpower" || value === "construction" || value === "supply";
}

export function workListTrackLabel(track: WorkListTrack) {
  if (track === "manpower") return "Manpower";
  if (track === "construction") return "Construction";
  return "Supply";
}

export function workListTrackNote(track: WorkListTrack) {
  if (track === "manpower") return "Manpower works — register, progress report, and expenditure";
  if (track === "construction") return "Construction works — register, progress report, and expenditure";
  return "Supply works — register, progress report, and expenditure";
}

/** Main items after opening Manpower / Construction / Supply */
export function workListTrackItems(companySlug: string, track: WorkListTrack) {
  const base = `/${companySlug}/work-list/${track}`;
  return [
    {
      id: "register",
      label: "Work Register",
      note: "Show all work list — with box system",
      href: `/${companySlug}/crm?track=${track}`,
    },
    {
      id: "progress",
      label: "Work Progress Report",
      note: "Show all work list — with box system",
      href: `/${companySlug}/progress?track=${track}`,
    },
    {
      id: "expenditure",
      label: "Work Expenditure",
      note: "Show all work list — with box system",
      href: `${base}/expenditure`,
    },
  ] as const;
}

/**
 * Sub-items under Work Expenditure — client Work_Expenditure_26-11-2026 order:
 * 1 Items Purchase · 2 Labour attendance · 3 Labour Payment · 4 individual ledger
 * 5 Office Administration · 6 individual payment received & expenses · 7 Total Expenditure
 */
export function workListExpenditureItems(companySlug: string, track: WorkListTrack) {
  const base = `/${companySlug}/work-list/${track}/expenditure`;
  const q = `track=${track}&from=work-list`;
  return [
    {
      id: "purchase",
      label: "1. Items Purchase",
      note: "Item, qty, shop, bill, payment and delivery",
      href: `${base}/purchase`,
    },
    {
      id: "attendance",
      label: "2. Labour Attendance",
      note: "Work attendance sheet — marks and day job descriptions",
      href: `${base}/attendance`,
    },
    {
      id: "labour-payment",
      label: "3. Labour Payment",
      note: "Billing, payment installments, balance",
      href: `${base}/labour-payment`,
    },
    {
      id: "individual-ledger",
      label: "4. Individual Ledger",
      note: "Person-wise ledger for this work track",
      href: `${base}/individual-ledger`,
    },
    {
      id: "office-admin",
      label: "5. Office Administration",
      note: "Office admin costs for running the work",
      href: `/${companySlug}/finance?${q}&focus=office`,
    },
    {
      id: "individual-payment",
      label: "6. Individual Payment",
      note: "Individual payment — received & expenses",
      href: `/${companySlug}/finance?${q}&focus=individual`,
    },
    {
      id: "total-expenditure",
      label: "7. Total Expenditure",
      note: "Combined expenditure / petty cash total",
      href: `/${companySlug}/finance?${q}&focus=petty`,
    },
  ] as const;
}
