import { describe, expect, it } from "vitest";
import { checkTicket, parseLotteryRss } from "./lottery";
import { parseFuel, parseGold } from "./market";
import { flattenOld, fold, searchWards } from "./wards";
import { PROVINCES } from "./power";
import { FINES } from "./fines";

const south = `<rss><channel><item><title>x</title><description>
[Cà Mau]     
ĐB: 375867
1: 82858
2: 32108
3: 77068 - 84666
4: 85573 - 53260 - 85752 - 67215 - 41052 - 38092 - 70545
5: 8179
6: 4214 - 3082 - 9491
7: 0778: 19
[Đồng Tháp]     
ĐB: 888544
1: 48893
7: 5928: 17</description><link>https://xskt.com.vn/xsmn/ngay-21-12-2026</link></item></channel></rss>`;

describe("xổ số", () => {
  const [day] = parseLotteryRss(south);
  const draw = day.draws[0];
  it("đọc ngày, đài và tách giải 7 với giải 8 viết dính nhau", () => {
    expect(day.date).toBe("2026-12-21");
    expect(day.draws.map((d) => d.province)).toEqual(["Cà Mau", "Đồng Tháp"]);
    expect(draw.prizes).toHaveLength(9);
    expect(draw.prizes[7]).toEqual(["077"]);
    expect(draw.prizes[8]).toEqual(["19"]);
  });
  it("miền Bắc không ghi tên đài", () => {
    const [d] = parseLotteryRss("<item><description>\nĐB: 13735\n7: 55 - 67</description><link>/ngay-1-2-2027</link></item>");
    expect(d).toMatchObject({ date: "2027-02-01", draws: [{ province: "Miền Bắc" }] });
    expect(d.draws[0].prizes[7]).toEqual(["55", "67"]);
  });
  it("dò vé đặc biệt, giải cuối, phụ đặc biệt, khuyến khích", () => {
    expect(checkTicket("375867", draw, true)).toEqual([{ prize: "Đặc biệt", number: "375867", amount: 2_000_000_000 }]);
    expect(checkTicket("123419", draw, true)).toEqual([{ prize: "Giải tám", number: "19", amount: 100_000 }]);
    expect(checkTicket("385867", draw, true)!.map((w) => w.prize)).toEqual(["Khuyến khích"]);
    expect(checkTicket("175867", draw, true)!.map((w) => w.prize)).toEqual(["Phụ đặc biệt"]);
    expect(checkTicket("111111", draw, true)).toEqual([]);
    expect(checkTicket("12345", draw, true)).toBeNull();
  });
});

describe("giá hôm nay", () => {
  it("chỉ lấy dòng đủ số liệu", () => {
    expect(parseGold({ prices: { SJL1L10: { buy: 1, sell: 2, change_sell: -1 }, SJ9999: { buy: 0, sell: 2 }, XAUUSD: { buy: 3000 } } })).toEqual({ world: 3000, items: [{ name: "Vàng miếng SJC", buy: 1, sell: 2, change: -1 }] });
    expect(parseGold({})).toBeNull();
    expect(parseFuel([[{ title: "E5", zone1_price: 1, zone2_price: 2, adjustment_change: -5, date: "2027-01-01 00:00:00" }, { title: "E5", zone1_price: 9, zone2_price: 9 }]])).toEqual({ date: "2027-01-01", items: [{ name: "E5", zone1: 1, zone2: 2, change: -5 }] });
    expect(parseFuel({ error: 1 })).toBeNull();
  });
});

describe("tra cứu địa chỉ, điện, phạt", () => {
  const wards = flattenOld([{ name: "Thành phố Hà Nội", districts: [{ name: "Quận Ba Đình", wards: [{ code: 1, name: "Phường Phúc Xá" }, { code: 2, name: "Phường Trúc Bạch" }] }] }]);
  it("tìm không cần dấu, kèm huyện", () => {
    expect(fold("Đắk  Lắk")).toBe("dak lak");
    expect(searchWards(wards, "phuc xa ba dinh").map((w) => w.code)).toEqual([1]);
    expect(searchWards(wards, "ba dinh")).toEqual([]);
    expect(searchWards(wards, "p")).toEqual([]);
    expect(searchWards(wards, "phường Trúc Bạch").map((w) => w.code)).toEqual([2]);
    expect(searchWards([{ name: "Xã Vạn Phúc", province: "Hà Nội" }], "phúc xá")).toEqual([]);
  });
  it("đủ 34 tỉnh, không trùng", () => {
    expect(PROVINCES).toHaveLength(34);
    expect(new Set(PROVINCES.map((p) => p.province)).size).toBe(34);
  });
  it("bảng phạt hợp lệ", () => {
    for (const x of FINES) {
      expect(x.ref, x.title).toMatch(/^Điều \d+/);
      if (!x.warning) expect(x.min).toBeLessThan(x.max);
    }
    expect(FINES.find((x) => x.vehicle === "car" && x.title.includes("điện thoại"))!.points).toBe(4);
  });
});
