export type Bill = { id: string; label: string; amount: number; payer: string; among: string[] };
export type Transfer = { from: string; to: string; amount: number };

/**
 * Số dư của từng người (dương = được nhận lại). Chia không hết thì những người đầu danh sách chịu thêm 1 đồng,
 * nên tổng số dư luôn bằng 0.
 */
export function balances(people: string[], bills: Bill[]): Record<string, number> {
  const result: Record<string, number> = Object.fromEntries(people.map((p) => [p, 0]));
  for (const bill of bills) {
    const among = bill.among.filter((p) => p in result);
    const amount = Math.round(bill.amount);
    if (!(bill.payer in result) || !among.length || amount <= 0) continue;
    result[bill.payer] += amount;
    const share = Math.floor(amount / among.length);
    const rest = amount - share * among.length;
    among.forEach((p, i) => {
      result[p] -= share + (i < rest ? 1 : 0);
    });
  }
  return result;
}

/** Ghép người nợ nhiều nhất với người được nhận nhiều nhất: tối đa (số người − 1) lần chuyển. */
export function settle(balance: Record<string, number>): Transfer[] {
  const open = Object.entries(balance).map(([name, value]) => ({ name, value }));
  const transfers: Transfer[] = [];
  for (;;) {
    open.sort((a, b) => a.value - b.value);
    const debtor = open[0];
    const creditor = open[open.length - 1];
    if (!debtor || debtor.value >= 0 || creditor.value <= 0) return transfers;
    const amount = Math.min(-debtor.value, creditor.value);
    transfers.push({ from: debtor.name, to: creditor.name, amount });
    debtor.value += amount;
    creditor.value -= amount;
  }
}
