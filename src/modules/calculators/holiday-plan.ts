/** Các đợt nghỉ lễ của một năm và cách xin phép để nghỉ dài hơn (nghỉ Thứ bảy, Chủ nhật). Thuần. */
import { addDays, parseDate, toIso, utcDate } from "./dates";
import { holidays, withCompensation } from "./workdays";

export type Break = { from: string; to: string; days: number; names: string[] };
export type Bridge = { leave: string[]; from: string; to: string; days: number };

const MAX_LEAVE = 2;

function offDays(year: number) {
  const list = withCompensation([year - 1, year, year + 1].flatMap(holidays), "sat-sun");
  const names = new Map(list.map((h) => [h.date, h.name]));
  const off = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6 || names.has(toIso(d));
  return { names, off };
}

/** Đợt nghỉ liền nhau có ít nhất một ngày lễ và từ 3 ngày trở lên, hoặc chính là ngày lễ. */
export function breaks(year: number): Break[] {
  const { names, off } = offDays(year);
  const out: Break[] = [];
  let d = utcDate(year, 1, 1);
  while (off(addDays(d, -1))) d = addDays(d, -1);
  while (d.getUTCFullYear() <= year) {
    if (!off(d)) {
      d = addDays(d, 1);
      continue;
    }
    const block: Date[] = [];
    for (; off(d); d = addDays(d, 1)) block.push(d);
    const holidayNames = [...new Set(block.map((x) => names.get(toIso(x))).filter((n): n is string => !!n && !n.startsWith("Nghỉ bù")))];
    if (holidayNames.length && block.some((x) => x.getUTCFullYear() === year)) out.push({ from: toIso(block[0]), to: toIso(block[block.length - 1]), days: block.length, names: holidayNames });
  }
  return out;
}

/** Xin tối đa 2 ngày phép chen giữa đợt lễ và ngày nghỉ kế bên: cách nghỉ được dài nhất cho mỗi đợt. */
export function bridge(b: Break): Bridge | null {
  const { off } = offDays(Number(b.from.slice(0, 4)));
  let best: Bridge | null = null;
  for (const side of [-1, 1]) {
    const edge = parseDate(side < 0 ? b.from : b.to)!;
    const leave: string[] = [];
    let d = addDays(edge, side);
    while (!off(d) && leave.length <= MAX_LEAVE) {
      leave.push(toIso(d));
      d = addDays(d, side);
    }
    if (!leave.length || leave.length > MAX_LEAVE) continue;
    while (off(addDays(d, side))) d = addDays(d, side);
    const from = side < 0 ? toIso(d) : b.from;
    const to = side < 0 ? b.to : toIso(d);
    const days = Math.round((parseDate(to)!.getTime() - parseDate(from)!.getTime()) / 86_400_000) + 1;
    // đáng xin khi được thêm ít nhất hai ngày nghỉ ngoài chính những ngày phép đó
    if (days - b.days - leave.length >= 1 && (!best || days / leave.length > best.days / best.leave.length)) best = { leave: leave.sort(), from, to, days };
  }
  return best;
}
