/** Mã ngân hàng dùng trong đường dẫn VietQR. Ngân hàng không có trong danh sách thì nhập mã (BIN) trực tiếp. */
export const BANKS = [
  ["VCB", "Vietcombank"], ["TCB", "Techcombank"], ["MB", "MB Bank"], ["BIDV", "BIDV"], ["ICB", "VietinBank"],
  ["VBA", "Agribank"], ["ACB", "ACB"], ["VPB", "VPBank"], ["TPB", "TPBank"], ["STB", "Sacombank"],
  ["HDB", "HDBank"], ["VIB", "VIB"], ["SHB", "SHB"], ["MSB", "MSB"], ["OCB", "OCB"], ["SEAB", "SeABank"],
] as const;

export function qrImageUrl(bank: string, account: string, opts: { amount?: number; note?: string; name?: string } = {}): string | null {
  const b = bank.trim();
  const a = account.replace(/\s/g, "");
  if (!/^[A-Za-z0-9]{2,20}$/.test(b) || !/^[A-Za-z0-9]{4,30}$/.test(a)) return null;
  const query = new URLSearchParams();
  if (opts.amount && opts.amount > 0) query.set("amount", String(Math.round(opts.amount)));
  if (opts.note) query.set("addInfo", opts.note.slice(0, 50));
  if (opts.name) query.set("accountName", opts.name.slice(0, 50));
  return `https://img.vietqr.io/image/${b}-${a}-compact2.png${query.size ? `?${query}` : ""}`;
}
