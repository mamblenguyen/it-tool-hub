/** Việc nhà hằng ngày: tiền xăng, gạch lát, sơn tường, so giá. Thuần. */

export function tripCost(km: number, litersPer100: number, pricePerLiter: number, extra = 0, people = 1) {
  if (!(km > 0 && litersPer100 > 0 && pricePerLiter > 0 && extra >= 0) || !Number.isInteger(people) || people < 1) return null;
  const liters = (km * litersPer100) / 100;
  const fuel = liters * pricePerLiter;
  const total = fuel + extra;
  return { liters, fuel, total, perKm: total / km, perPerson: total / people };
}

/** Số viên gạch cho sàn `length` × `width` mét, gạch `a` × `b` cm, cộng `wastePct`% hao hụt do cắt, vỡ. */
export function tiles(length: number, width: number, a: number, b: number, wastePct: number, perBox = 0) {
  if (!(length > 0 && width > 0 && a > 0 && b > 0 && wastePct >= 0 && wastePct <= 100 && perBox >= 0)) return null;
  const area = length * width;
  const exact = area / ((a / 100) * (b / 100));
  // trừ một chút để sai số dấu phẩy động không làm dư một viên
  const count = Math.ceil(exact * (1 + wastePct / 100) - 1e-9);
  return { area, count, boxes: perBox > 0 ? Math.ceil(count / perBox) : null };
}

/** Lít sơn cho bốn bức tường một phòng (tùy chọn thêm trần), trừ diện tích cửa. */
export function paint(o: { length: number; width: number; height: number; openings: number; coats: number; coverage: number; ceiling: boolean }) {
  const { length, width, height, openings, coats, coverage, ceiling } = o;
  if (!(length > 0 && width > 0 && height > 0 && openings >= 0 && coats > 0 && coverage > 0)) return null;
  const area = 2 * (length + width) * height - openings + (ceiling ? length * width : 0);
  if (area <= 0) return null;
  return { area, liters: Math.ceil(((area * coats) / coverage) * 10 - 1e-9) / 10 };
}

/** So giá theo đơn vị. Trả về đơn giá từng món (null nếu thiếu số), vị trí rẻ nhất và % đắt hơn. */
export function compareUnitPrices(items: { price: number; quantity: number }[]) {
  const unit = items.map((i) => (i.price > 0 && i.quantity > 0 ? i.price / i.quantity : null));
  const valid = unit.filter((u): u is number => u !== null);
  const min = valid.length ? Math.min(...valid) : null;
  return {
    rows: unit.map((u) => (u === null || min === null ? null : { unit: u, cheapest: u - min < min * 1e-9, morePct: ((u - min) / min) * 100 })),
    count: valid.length,
  };
}
