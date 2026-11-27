import { describe, expect, it } from "vitest";
import { isNoneText, isSimilarTitle, parseDiffStat, parseReport } from "./model";

describe("parseDiffStat", () => {
  const sample = ` backend/package-lock.json                  | 15 +++++++++++++++
 backend/package.json                       |  1 +
 backend/src/auth/auth.controller.ts        |  7 ++++++-
 backend/src/coupons/coupons.controller.ts  |  5 ++++-
 5 files changed, 29 insertions(+), 2 deletions(-)`;

  it("reads files and the exact totals from the summary line", () => {
    const s = parseDiffStat(sample)!;
    expect(s).toMatchObject({ fileCount: 5, insertions: 29, deletions: 2 });
    expect(s.files).toHaveLength(4);
    expect(s.files[0]).toMatchObject({ path: "backend/package-lock.json", changes: 15, plus: 15, minus: 0 });
    expect(s.files[2]).toMatchObject({ path: "backend/src/auth/auth.controller.ts", changes: 7, plus: 6, minus: 1 });
  });

  it("handles a single insertion / deletion, binary files and missing summary", () => {
    expect(parseDiffStat(" a.txt | 1 +\n 1 file changed, 1 insertion(+)")).toMatchObject({ fileCount: 1, insertions: 1, deletions: 0 });
    expect(parseDiffStat(" logo.png | Bin 0 -> 1234 bytes\n 1 file changed, 0 insertions(+), 0 deletions(-)")!.files[0]).toMatchObject({ binary: true });
    expect(parseDiffStat(" a.ts | 3 ++-")).toMatchObject({ fileCount: 1, insertions: 2, deletions: 1 });
  });

  it("returns null for empty or unrelated text", () => {
    expect(parseDiffStat("")).toBeNull();
    expect(parseDiffStat("nothing here")).toBeNull();
  });
});

describe("parseReport", () => {
  it("splits Claude's report by headings", () => {
    const s = parseReport("## Đã làm\n- sửa a.ts\n## Cách kiểm tra\n- npm test\n## Chưa kiểm chứng\nKhông có");
    expect(s.map((x) => x.title)).toEqual(["Đã làm", "Cách kiểm tra", "Chưa kiểm chứng"]);
    expect(s[0].body).toBe("- sửa a.ts");
  });

  it("keeps free text (old-format reports) as one untitled section", () => {
    expect(parseReport("Đã sửa xong.\n**Thay đổi:**\n- a")).toEqual([{ title: "", body: "Đã sửa xong.\n**Thay đổi:**\n- a" }]);
    expect(parseReport("   ")).toEqual([]);
  });

  it("drops the wrong 'not committed / not pushed' sentence older reports contain", () => {
    expect(parseReport("Đã sửa xong.\n\nChưa commit, chưa push.")).toEqual([{ title: "", body: "Đã sửa xong." }]);
    expect(parseReport("## Đã làm\n- a\n- Chưa push.")[0].body).toBe("- a");
  });

  it("recognises an empty 'unverified' section", () => {
    expect(isNoneText("Không có")).toBe(true);
    expect(isNoneText("- Không có.")).toBe(true);
    expect(isNoneText("- Chưa chạy thử 429")).toBe(false);
  });
});

describe("isSimilarTitle", () => {
  it("matches the same task worded differently", () => {
    expect(isSimilarTitle("Giới hạn số lần thử đăng nhập/đăng ký", "giới hạn số lần thử đăng nhập và đăng ký")).toBe(true);
    expect(isSimilarTitle("Bắt buộc JWT_SECRET, bỏ fallback 'dev-secret'", "Bỏ fallback dev-secret và bắt buộc JWT_SECRET")).toBe(true);
    expect(isSimilarTitle("Add rate limit to login endpoint", "Add rate limit to the login endpoint")).toBe(true);
  });

  it("does not merge different tasks", () => {
    expect(isSimilarTitle("Kiểm tra trạng thái đơn khi cập nhật paymentStatus", "Giới hạn số lần thử đăng nhập/đăng ký")).toBe(false);
    expect(isSimilarTitle("Thêm validate email ở form đăng ký", "Thêm validate số điện thoại ở form đăng ký")).toBe(false);
  });

  it("is strict for very short titles", () => {
    expect(isSimilarTitle("Fix lint", "Fix lint")).toBe(true);
    expect(isSimilarTitle("Fix lint", "Fix tests")).toBe(false);
    expect(isSimilarTitle("", "x")).toBe(false);
  });
});
