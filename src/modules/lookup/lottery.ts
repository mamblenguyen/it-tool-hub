/** Kết quả xổ số từ RSS của xskt.com.vn và dò vé. Thuần. */

export const REGIONS = [
  { id: "mb", label: "Miền Bắc", feed: "https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss" },
  { id: "mt", label: "Miền Trung", feed: "https://xskt.com.vn/rss-feed/mien-trung-xsmt.rss" },
  { id: "mn", label: "Miền Nam", feed: "https://xskt.com.vn/rss-feed/mien-nam-xsmn.rss" },
] as const;
export type Region = (typeof REGIONS)[number]["id"];

/** `prizes[0]` là giải đặc biệt, rồi giải 1 đến giải cuối. */
export type Draw = { province: string; prizes: string[][] };
export type Day = { date: string; draws: Draw[] };

function parseDraws(body: string): Draw[] {
  const draws: Draw[] = [];
  let current: Draw | null = null;
  // RSS viết giải 8 dính liền dòng giải 7: "7: 0778: 19" nghĩa là giải 7: 077, giải 8: 19
  const text = body.replace(/^(\s*7:.*?)8:\s*(\d{2})\s*$/gm, "$1\n8: $2");
  for (const line of text.split(/\r?\n/)) {
    const province = /^\s*\[(.+?)\]/.exec(line);
    if (province) {
      current = { province: province[1], prizes: [] };
      draws.push(current);
      continue;
    }
    const prize = /^\s*(ĐB|[1-8])\s*:\s*(.+)$/.exec(line);
    if (!prize) continue;
    if (!current) {
      current = { province: "Miền Bắc", prizes: [] };
      draws.push(current);
    }
    const index = prize[1] === "ĐB" ? 0 : Number(prize[1]);
    current.prizes[index] = prize[2].match(/\d+/g) ?? [];
  }
  return draws.filter((d) => d.prizes[0]?.length);
}

export function parseLotteryRss(xml: string): Day[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    // ngày đầy đủ nằm trong đường dẫn: .../ngay-21-12-2026
    const date = /ngay-(\d{1,2})-(\d{1,2})-(\d{4})/.exec(item);
    const body = /<description>([\s\S]*?)<\/description>/.exec(item)?.[1] ?? "";
    const draws = parseDraws(body);
    return date && draws.length ? [{ date: `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`, draws }] : [];
  });
}

export const PRIZE_NAMES = ["Đặc biệt", "Giải nhất", "Giải nhì", "Giải ba", "Giải tư", "Giải năm", "Giải sáu", "Giải bảy", "Giải tám"];
/** Vé 10.000 đ của miền Trung và miền Nam (6 chữ số). Miền Bắc trả thưởng theo ký hiệu vé nên không ghi tiền. */
const SOUTH_AMOUNT = [2_000_000_000, 30_000_000, 15_000_000, 10_000_000, 3_000_000, 1_000_000, 400_000, 200_000, 100_000];
const SIDE_PRIZE = 50_000_000;
const CONSOLATION = 6_000_000;

export type Win = { prize: string; number: string; amount: number | null };

/** Dò một vé với kết quả một đài. Null nếu số vé sai độ dài. */
export function checkTicket(ticket: string, draw: Draw, south: boolean): Win[] | null {
  const special = draw.prizes[0]?.[0] ?? "";
  if (!/^\d+$/.test(ticket) || ticket.length !== special.length) return null;
  const wins: Win[] = [];
  draw.prizes.forEach((numbers, i) => {
    for (const n of numbers ?? []) if (ticket.endsWith(n)) wins.push({ prize: PRIZE_NAMES[i], number: n, amount: south ? SOUTH_AMOUNT[i] : null });
  });
  if (south && ticket !== special) {
    const wrong = [...special].filter((c, i) => c !== ticket[i]).length;
    if (ticket.slice(1) === special.slice(1)) wins.push({ prize: "Phụ đặc biệt", number: special, amount: SIDE_PRIZE });
    else if (wrong === 1 && ticket[0] === special[0]) wins.push({ prize: "Khuyến khích", number: special, amount: CONSOLATION });
  }
  return wins;
}
