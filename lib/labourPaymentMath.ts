/**
 * Client Labour Payment Excel formulas (Labour_Payment 28-11-2026.xlsx):
 *   Amount              = Working Days × Rate Per Day
 *   Total Payment Amount = running sum of Amount (within same SL No. / person)
 *   Total Payment Done   = running sum of Actual Payment Done (same person)
 *   Balance              = Total Payment Amount − Total Payment Done
 *   Footer totals        = last cumulative values for that person series
 *     (sheet-wide: sum of Amount / Actual equals those finals when one person)
 */

export function labourAmount(workingDays: number, ratePerDay: number) {
  return Math.round((Number(workingDays) || 0) * (Number(ratePerDay) || 0) * 100) / 100;
}

/** Running totals within each personNo group (client installment style). */
export function withRunningTotals<
  T extends { personNo: number; amount: number; actualPayment: number },
>(lines: T[]) {
  const runningAmount = new Map<number, number>();
  const runningPaid = new Map<number, number>();
  return lines.map((line) => {
    const key = Number(line.personNo) || 1;
    const totalPaymentAmount =
      Math.round(((runningAmount.get(key) || 0) + (Number(line.amount) || 0)) * 100) / 100;
    const totalPaymentDone =
      Math.round(((runningPaid.get(key) || 0) + (Number(line.actualPayment) || 0)) * 100) / 100;
    runningAmount.set(key, totalPaymentAmount);
    runningPaid.set(key, totalPaymentDone);
    return {
      ...line,
      totalPaymentAmount,
      totalPaymentDone,
      balance: Math.round((totalPaymentAmount - totalPaymentDone) * 100) / 100,
    };
  });
}

/**
 * Footer totals per client sheet:
 * Total Payment Amount / Total Payment Done / Balance = last cumulative
 * of each person, summed (equals SUM(Amount) and SUM(Actual) across rows).
 */
export function labourPaymentFooterTotals(
  lines: Array<{ amount?: number; actualPayment?: number; totalPaymentAmount?: number; totalPaymentDone?: number; balance?: number; personNo?: number }>,
) {
  const lastByPerson = new Map<number, { totalPaymentAmount: number; totalPaymentDone: number; balance: number }>();
  for (const line of lines) {
    const key = Number(line.personNo) || 1;
    lastByPerson.set(key, {
      totalPaymentAmount: Number(line.totalPaymentAmount) || 0,
      totalPaymentDone: Number(line.totalPaymentDone) || 0,
      balance: Number(line.balance) || 0,
    });
  }
  let totalPaymentAmount = 0;
  let totalPaymentDone = 0;
  let balance = 0;
  for (const v of lastByPerson.values()) {
    totalPaymentAmount += v.totalPaymentAmount;
    totalPaymentDone += v.totalPaymentDone;
    balance += v.balance;
  }
  // Prefer sum of line amounts/actuals (same as last cumulatives per person)
  const sumAmount = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const sumActual = lines.reduce((s, l) => s + (Number(l.actualPayment) || 0), 0);
  return {
    totalPaymentAmount: Math.round((lastByPerson.size ? totalPaymentAmount : sumAmount) * 100) / 100,
    totalPaymentDone: Math.round((lastByPerson.size ? totalPaymentDone : sumActual) * 100) / 100,
    balance: Math.round((lastByPerson.size ? balance : sumAmount - sumActual) * 100) / 100,
    sumAmount: Math.round(sumAmount * 100) / 100,
    sumActual: Math.round(sumActual * 100) / 100,
  };
}
