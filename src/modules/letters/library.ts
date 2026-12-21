import { DEFAULT_LETTERS } from "./defaults";
import { BATCH_01 } from "./batches/batch-01";
import { BATCH_02 } from "./batches/batch-02";
import { BATCH_03 } from "./batches/batch-03";
import { BATCH_04 } from "./batches/batch-04";
import { BATCH_05 } from "./batches/batch-05";
import { BATCH_06 } from "./batches/batch-06";
import { BATCH_07 } from "./batches/batch-07";
import { BATCH_08 } from "./batches/batch-08";
import { BATCH_09 } from "./batches/batch-09";
import { BATCH_10 } from "./batches/batch-10";
import { BATCH_11 } from "./batches/batch-11";
import { BATCH_12 } from "./batches/batch-12";
import { BATCH_13 } from "./batches/batch-13";
import { BATCH_14 } from "./batches/batch-14";
import { BATCH_15 } from "./batches/batch-15";
import { BATCH_16 } from "./batches/batch-16";
import { BATCH_17 } from "./batches/batch-17";
import { BATCH_18 } from "./batches/batch-18";
import { BATCH_19 } from "./batches/batch-19";
import { BATCH_20 } from "./batches/batch-20";
import { BATCH_21 } from "./batches/batch-21";
import { BATCH_22 } from "./batches/batch-22";
import { BATCH_23 } from "./batches/batch-23";
import { BATCH_24 } from "./batches/batch-24";
import { BATCH_25 } from "./batches/batch-25";
import { BATCH_26 } from "./batches/batch-26";
import { BATCH_27 } from "./batches/batch-27";
import { BATCH_28 } from "./batches/batch-28";
import { BATCH_29 } from "./batches/batch-29";

type Letter = { title: string; body: string };

/** 29 mảng chủ đề (công việc, gia đình, sức khỏe, tiền bạc, học tập, cảm xúc, tình yêu, làm cha mẹ, tuổi tác, thời gian, đời sống số, thiên nhiên, bữa cơm, kiên trì, tử tế...) và 23 thư mở đầu: tổng 999 thư. */
const TOPICS: readonly (readonly Letter[])[] = [DEFAULT_LETTERS, BATCH_01, BATCH_02, BATCH_03, BATCH_04, BATCH_05, BATCH_06, BATCH_07, BATCH_08, BATCH_09, BATCH_10, BATCH_11, BATCH_12, BATCH_13, BATCH_14, BATCH_15, BATCH_16, BATCH_17, BATCH_18, BATCH_19, BATCH_20, BATCH_21, BATCH_22, BATCH_23, BATCH_24, BATCH_25, BATCH_26, BATCH_27, BATCH_28, BATCH_29];

/** Xếp xen kẽ các mảng: lần lượt mỗi mảng một thư, nên hai ngày liền nhau hiếm khi cùng chủ đề. */
export function interleave(groups: readonly (readonly Letter[])[]): Letter[] {
  const out: Letter[] = [];
  const longest = Math.max(0, ...groups.map((g) => g.length));
  for (let round = 0; round < longest; round++) for (const g of groups) if (round < g.length) out.push(g[round]);
  return out;
}

/**
 * Bộ thư của IT Tool Hub: các thư do chính Hub viết (nội dung gốc, không lấy từ sách nào), tự nạp vào database ở lần đầu.
 * Quản trị viên sửa, ẩn, xóa hoặc thêm thư riêng ở /admin/letters; thư đã nạp không bị ghi đè khi Hub cập nhật.
 */
export const LETTER_LIBRARY: Letter[] = interleave(TOPICS);
