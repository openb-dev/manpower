export const WORK_LIST_TRACKS = ["manpower", "construction", "supply"] as const;

export type WorkListTrack = (typeof WORK_LIST_TRACKS)[number];

/** CRM contractType codes for each Work List track */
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
export function workListTrackItems(companySlug: string, track: WorkListTrack) {
  const base = `/${companySlug}/work-list/${track}`;
  const label = workListTrackLabel(track);
  return [
    {
      id: "register",
      label: "Work Register",
      note: `Show ${label} works with box system`,
      href: `/${companySlug}/crm?track=${track}`,
    },
    {
      id: "progress",
      label: "Work Progress Report",
      note: `Show ${label} works with box system`,
      href: `/${companySlug}/progress?track=${track}`,
    },
    {
      id: "expenditure",
      label: "Work Expenditure",
      note: `Show ${label} works with box system`,
      href: `${base}/expenditure`,
    },
  ] as const;
}

/**
 * Sub-items under Work Expenditure — client flowchart order:
 * 1 Items Purchase · 2 Labour attendance · 3 Labour Payment · 4 individual ledger
 * 5 Office Administration · 6 individual payment received & expenses · 7 Total Expenditure
 */
export function workListExpenditureItems(companySlug: string, track: WorkListTrack) {
  const base = `/${companySlug}/work-list/${track}/expenditure`;
  const q = `track=${track}&from=work-list`;
  const label = workListTrackLabel(track);
  return [
    {
      id: "purchase",
      label: "1. Items Purchase",
      note: `Item, qty, shop, bill — ${label} works only`,
      href: `${base}/purchase`,
    },
    {
      id: "attendance",
      label: "2. Labour Attendance",
      note: `Attendance — ${label} works only`,
      href: `${base}/attendance`,
    },
    {
      id: "labour-payment",
      label: "3. Labour Payment",
      note: `Billing & payments — ${label} works only`,
      href: `${base}/labour-payment`,
    },
    {
      id: "individual-ledger",
      label: "4. Individual Ledger",
      note: `Person-wise ledger — ${label} works only`,
      href: `${base}/individual-ledger`,
    },
    {
      id: "office-admin",
      label: "5. Office Administration",
      note: "Office admin costs (Petty Cash related)",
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
