/**
 * Client Labour Payment Excel formulas (Labour_Payment 28-11-2026.xlsx):
 *   Amount              = Working Days × Rate Per Day
 *   Total Payment Amount = running sum of Amount down the sheet
 *                        (first row = Amount; next = prev Total + Amount)
 *   Total Payment Done   = running sum of Actual Payment Done
 *                        (first row = Actual; next = prev Total Done + Actual)
 *   Balance              = Total Payment Amount − Total Payment Done
 *   Footer               = last row’s Total Payment Amount / Done / Balance
 */

export function labourAmount(workingDays: number, ratePerDay: number) {
  return Math.round((Number(workingDays) || 0) * (Number(ratePerDay) || 0) * 100) / 100;
}

/** Sheet-continuous running totals — same as client Excel (I_prev+H, L_prev+K). */
export function withRunningTotals<
  T extends { amount: number; actualPayment: number; personNo?: number },
>(lines: T[]) {
  let runningAmount = 0;
  let runningPaid = 0;
  return lines.map((line) => {
    runningAmount = Math.round((runningAmount + (Number(line.amount) || 0)) * 100) / 100;
    runningPaid = Math.round((runningPaid + (Number(line.actualPayment) || 0)) * 100) / 100;
    return {
      ...line,
      totalPaymentAmount: runningAmount,
      totalPaymentDone: runningPaid,
      balance: Math.round((runningAmount - runningPaid) * 100) / 100,
    };
  });
}

/** Footer = last cumulative row (client Total = I_last / L_last / M_last). */
export function labourPaymentFooterTotals(
  lines: Array<{
    amount?: number;
    actualPayment?: number;
    totalPaymentAmount?: number;
    totalPaymentDone?: number;
    balance?: number;
  }>,
) {
  if (!lines.length) {
    return { totalPaymentAmount: 0, totalPaymentDone: 0, balance: 0, sumAmount: 0, sumActual: 0 };
  }
  const last = lines[lines.length - 1];
  const sumAmount = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const sumActual = lines.reduce((s, l) => s + (Number(l.actualPayment) || 0), 0);
  return {
    totalPaymentAmount: Math.round((Number(last.totalPaymentAmount) || sumAmount) * 100) / 100,
    totalPaymentDone: Math.round((Number(last.totalPaymentDone) || sumActual) * 100) / 100,
    balance: Math.round((Number(last.balance) ?? sumAmount - sumActual) * 100) / 100,
    sumAmount: Math.round(sumAmount * 100) / 100,
    sumActual: Math.round(sumActual * 100) / 100,
  };
}
