import { describe, expect, it } from "vitest";
import { blendByMask, featherMask, safeFileName, sniffImageType } from "./image-io";
import { fileUrl, formatBytes, isRepoId, modelBytes, MODELS, normalizeHost } from "./models";
import { applyPreset, approxTokens, buildPrompt, joinParts, STYLE_PRESETS } from "./prompts";
import { CLOUD_MODELS, CLOUD_SIZES, cloudModel, editOutputSize, estimateNeurons, imagesPerDay, nearestAspect } from "./cloud-models";
import { fitWithin, planTiles } from "./tiles";

describe("chia mảnh phóng to", () => {
  it("các lõi phủ kín ảnh, không chồng nhau; đầu vào nằm trong ảnh", () => {
    for (const [w, h, t] of [[1000, 700, 160], [64, 64, 128], [161, 17, 160]] as const) {
      const covered = new Uint8Array(w * h);
      for (const { core, input } of planTiles(w, h, t, 16)) {
        expect(input.x).toBeGreaterThanOrEqual(0);
        expect(input.y).toBeGreaterThanOrEqual(0);
        expect(input.x + input.w).toBeLessThanOrEqual(w);
        expect(input.y + input.h).toBeLessThanOrEqual(h);
        expect(input.x).toBeLessThanOrEqual(core.x);
        expect(input.x + input.w).toBeGreaterThanOrEqual(core.x + core.w);
        for (let y = core.y; y < core.y + core.h; y++) for (let x = core.x; x < core.x + core.w; x++) covered[y * w + x]++;
      }
      expect(covered.every((c) => c === 1)).toBe(true);
    }
    expect(planTiles(0, 10, 64, 8)).toEqual([]);
    expect(fitWithin(4000, 2000, 1000)).toEqual({ width: 1000, height: 500 });
    expect(fitWithin(300, 200, 1000)).toEqual({ width: 300, height: 200 });
  });
});

describe("ảnh đầu vào", () => {
  it("nhận diện loại file theo nội dung, từ chối SVG / file lạ", () => {
    expect(sniffImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(sniffImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(sniffImageType(new TextEncoder().encode("GIF89a"))).toBe("gif");
    expect(sniffImageType(new TextEncoder().encode("<svg xmlns="))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("MZ\x90\0"))).toBeNull();
  });

  it("tên file tải về an toàn", () => {
    expect(safeFileName("Chú chó phi hành gia / ../../etc", "png")).toBe("chu-cho-phi-hanh-gia-etc.png");
    expect(safeFileName("***", "jpg")).toBe("ai-image.jpg");
  });

  it("làm mềm mask giữ giá trị trong [0,255] và trộn đúng theo mask", () => {
    const mask = new Uint8ClampedArray(49);
    mask[24] = 255; // tâm ảnh 7×7
    const soft = featherMask(mask, 7, 7, 1);
    expect(soft[24]).toBeGreaterThan(0);
    expect(soft[24]).toBeLessThan(255);
    expect(soft[0]).toBe(0); // 2 lượt bán kính 1 chỉ lan tới khoảng cách 2
    const base = { data: new Uint8ClampedArray([10, 10, 10, 255, 10, 10, 10, 255]), width: 2, height: 1 };
    const top = { data: new Uint8ClampedArray([200, 200, 200, 255, 200, 200, 200, 255]), width: 2, height: 1 };
    const out = blendByMask(base, top, new Uint8ClampedArray([255, 0]));
    expect(Array.from(out.data)).toEqual([200, 200, 200, 255, 10, 10, 10, 255]);
  });
});

describe("prompt", () => {
  it("ghép preset, bỏ trùng lặp, chuẩn hoá dấu phẩy", () => {
    expect(joinParts(["a cat,  cute ", "Cute, ,fluffy"])).toBe("a cat, cute, fluffy");
    const r = applyPreset("a red car", "", "product");
    expect(r.prompt.startsWith("a red car, professional product photography")).toBe(true);
    expect(r.negative).toContain("clutter");
    expect(applyPreset("x", "y", "khong-co").prompt).toBe("x");
    expect(STYLE_PRESETS.filter((p) => p.positive)).toHaveLength(12);
  });

  it("Prompt Builder ghép đúng thứ tự và negative theo nhóm", () => {
    const r = buildPrompt({ subject: "an old fisherman", details: "smiling", style: "oil painting", lighting: "golden hour lighting", negatives: ["text"], extraNegative: "hat" });
    expect(r.prompt).toBe("oil painting of an old fisherman, smiling, golden hour lighting");
    expect(r.negative).toBe("text, watermark, signature, logo, hat");
    expect(buildPrompt({ subject: "", details: "", negatives: [], extraNegative: "" })).toEqual({ prompt: "", negative: "" });
    expect(approxTokens("a cat, very cute")).toBe(5);
  });
});

describe("danh mục mô hình", () => {
  it("mọi mô hình có giấy phép, nguồn chính thức (https) và dung lượng", () => {
    for (const m of MODELS) {
      expect(m.license, m.id).toBeTruthy();
      expect(m.licenseUrl).toMatch(/^https:\/\//);
      expect(m.sourceUrl).toMatch(/^https:\/\//);
      expect(modelBytes(m)).toBeGreaterThan(1_000_000);
      expect(isRepoId(m.repo)).toBe(true);
    }
    expect(MODELS.map((m) => m.id)).toEqual(["u2net", "modnet", "swin2sr-x2", "swin2sr-x4"]);
  });

  it("kiểm tra repo / địa chỉ do quản trị nhập tay", () => {
    expect(isRepoId("BritishWerewolf/U-2-Net")).toBe(true);
    expect(isRepoId("../etc/passwd")).toBe(false);
    expect(isRepoId("a/b/c")).toBe(false);
    expect(isRepoId("javascript:alert(1)")).toBe(false);
    expect(normalizeHost("https://huggingface.co/")).toBe("https://huggingface.co");
    expect(normalizeHost("http://evil.example")).toBe("https://huggingface.co");
    expect(normalizeHost("không phải url")).toBe("https://huggingface.co");
    expect(normalizeHost("http://localhost:8080/models")).toBe("http://localhost:8080/models");
    expect(fileUrl("https://huggingface.co", "a/b", "unet/model.onnx")).toBe("https://huggingface.co/a/b/resolve/main/unet/model.onnx");
    expect(formatBytes(2_580_000_000)).toBe("2.58 GB");
  });
});

describe("nhận biết yêu cầu sửa chữ", () => {
  it("nhận biết yêu cầu viết / sửa chữ (mô hình không làm được)", async () => {
    const { looksLikeTextEdit } = await import("./prompt-language");
    expect(looksLikeTextEdit("Đổi chữ Trà Vinh thành Vĩnh Long")).toBe(true);
    expect(looksLikeTextEdit("chuyển từ chữ Trà Vinh sang Vĩnh Long")).toBe(true);
    expect(looksLikeTextEdit("thay tên tỉnh trên banner thành Bến Tre")).toBe(true);
    expect(looksLikeTextEdit("sửa tiêu đề thành Khai trương")).toBe(true);
    expect(looksLikeTextEdit('banner với dòng chữ "Giảm giá 50%"')).toBe(true);
    expect(looksLikeTextEdit("change the text to SALE")).toBe(true);
    expect(looksLikeTextEdit("a sign that says hello")).toBe(true);
    expect(looksLikeTextEdit("đổi màu áo thành màu đỏ")).toBe(false);
    expect(looksLikeTextEdit("same scene in winter with snow")).toBe(false);
  });
});

describe("sửa chữ trên ảnh", () => {
  // ảnh 20×10: nền xanh dương (20,60,160), "chữ" vàng (250,210,20) ở giữa x 6..13, y 3..6
  const W = 20;
  const H = 10;
  const make = () => {
    const d = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const text = x >= 6 && x <= 13 && y >= 3 && y <= 6;
        d.set(text ? [250, 210, 20, 255] : [20, 60, 160, 255], i);
      }
    return d;
  };

  it("chuẩn hoá khung kéo ngược / tràn ảnh", async () => {
    const { normalizeBox } = await import("./text-replace");
    expect(normalizeBox({ x: 15, y: 8, w: -10, h: -6 }, W, H)).toEqual({ x: 5, y: 2, w: 10, h: 6 });
    expect(normalizeBox({ x: -5, y: 0, w: 100, h: 1 }, W, H)).toEqual({ x: 0, y: 0, w: 20, h: 4 });
  });

  it("đoán đúng màu nền và màu chữ cũ trong vùng khoanh", async () => {
    const { detectColors, toHex } = await import("./text-replace");
    const c = detectColors(make(), W, { x: 4, y: 1, w: 12, h: 8 });
    expect(c.background).toEqual([20, 60, 160]);
    expect(toHex(c.text)).toBe("#fad214");
  });

  it("xoá chữ cũ bằng nền nội suy từ viền, không đụng phần ngoài khung", async () => {
    const { fillFromBorder } = await import("./text-replace");
    const d = make();
    fillFromBorder(d, W, H, { x: 5, y: 2, w: 10, h: 6 }, 2);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        expect([d[i], d[i + 1], d[i + 2]]).toEqual([20, 60, 160]); // không còn điểm vàng nào
      }
  });

  it("tự co cỡ chữ vừa cả chiều rộng lẫn chiều cao khung", async () => {
    const { fitFontSize } = await import("./text-replace");
    const box = { x: 0, y: 0, w: 500, h: 100 };
    const wide = fitFontSize((s) => s * 10, box, 1); // chữ dài: bị giới hạn bởi chiều rộng
    expect(wide * 10).toBeLessThanOrEqual(500 * 0.92);
    expect((wide + 1) * 10).toBeGreaterThan(500 * 0.92);
    const short = fitFontSize((s) => s * 0.5, box, 1); // chữ ngắn: bị giới hạn bởi chiều cao
    expect(short).toBe(Math.floor((100 * 0.92) / 1.15));
    expect(fitFontSize((s) => s, box, 2)).toBeLessThan(short);
  });
});

describe("mô hình Cloudflare Workers AI", () => {
  it("danh mục: id Workers AI, khả năng sửa ảnh, số ảnh tham chiếu", () => {
    expect(CLOUD_MODELS.filter((m) => m.provider === "cloudflare").map((m) => m.cf)).toEqual(["@cf/black-forest-labs/flux-2-klein-4b", "@cf/black-forest-labs/flux-2-klein-9b", "@cf/black-forest-labs/flux-1-schnell"]);
    // Gemini: trả phí, sửa ảnh được, không dùng hạn mức neurons miễn phí của Hub
    for (const m of CLOUD_MODELS.filter((x) => x.provider === "gemini")) {
      expect(m).toMatchObject({ api: "gemini", edit: true, seed: false });
      expect(estimateNeurons(m.id, 1024, 1024)).toBe(0);
    }
    expect(CLOUD_MODELS.filter((m) => m.provider === "gemini").map((m) => m.cf)).toEqual([
      "gemini-3.1-flash-lite-image",
      "gemini-3.1-flash-image",
      "gemini-3-pro-image",
    ]);
    expect(nearestAspect(1024, 1024)).toBe("1:1");
    expect(nearestAspect(1024, 576)).toBe("16:9");
    expect(nearestAspect(768, 1024)).toBe("3:4");
    expect(cloudModel("flux-2-klein-4b")).toMatchObject({ edit: true, maxRefs: 4, api: "multipart" });
    expect(cloudModel("flux-1-schnell")).toMatchObject({ edit: false, sizes: false, api: "json" });
    expect(cloudModel("khong-co")).toBeUndefined();
  });

  it("kích thước ra là bội số 16, ≤ ~1 MP", () => {
    for (const s of CLOUD_SIZES) {
      expect(s.width % 16).toBe(0);
      expect(s.height % 16).toBe(0);
      expect(s.width * s.height).toBeLessThanOrEqual(1024 * 1024);
    }
    expect(editOutputSize(1536, 1024)).toEqual({ width: 1024, height: 688 });
    expect(editOutputSize(600, 900)).toEqual({ width: 688, height: 1024 });
  });

  it("ước lượng hạn mức miễn phí theo bảng giá neurons", () => {
    expect(estimateNeurons("flux-1-schnell", 1024, 1024)).toBeCloseTo(57.6, 5);
    expect(estimateNeurons("flux-2-klein-4b", 1024, 1024, 1)).toBeCloseTo(4 * 26.05 + 5.37, 5);
    expect(imagesPerDay("flux-1-schnell", 1024, 1024)).toBe(173);
    expect(imagesPerDay("flux-2-klein-4b", 1024, 1024, 1)).toBe(91);
    expect(imagesPerDay("flux-2-klein-9b", 1024, 1024)).toBe(7);
    expect(imagesPerDay("flux-2-klein-4b", 512, 512)).toBeGreaterThan(imagesPerDay("flux-2-klein-4b", 1024, 1024));
  });
});
