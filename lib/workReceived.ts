/** Stage of an entry that is only applied for: it stays in the EMD Register. */
export const TENDER_STAGE = "TENDER_EMD";

type WorkEntry = {
  workStatus?: string | null;
  pgAmount?: unknown;
  workPayments?: unknown;
  _count?: { invoices: number; purchases: number };
};

/** A P.G., bill, purchase or payment only exists after the work is won. */
export function hasWorkActivity(work: WorkEntry) {
  return (
    Number(work.pgAmount || 0) > 0 ||
    (Array.isArray(work.workPayments) && work.workPayments.length > 0) ||
    Boolean(work._count?.invoices || work._count?.purchases)
  );
}

/** Only received works are shown in the Work Register. */
export function isWorkReceived(work: WorkEntry) {
  return work.workStatus !== TENDER_STAGE || hasWorkActivity(work);
}
