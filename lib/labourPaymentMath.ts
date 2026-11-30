/** Running totals within each personNo group (client Labour Payment PDF style). */
export function withRunningTotals<T extends { personNo: number; amount: number; actualPayment: number }>(
  lines: T[],
) {
  const runningAmount = new Map<number, number>();
  const runningPaid = new Map<number, number>();
  return lines.map((line) => {
    const key = line.personNo || 1;
    const totalPaymentAmount = Math.round(((runningAmount.get(key) || 0) + line.amount) * 100) / 100;
    const totalPaymentDone = Math.round(((runningPaid.get(key) || 0) + line.actualPayment) * 100) / 100;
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
