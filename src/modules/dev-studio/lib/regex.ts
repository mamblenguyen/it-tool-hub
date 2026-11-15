export type RegexMatchItem = {
  index: number;
  length: number;
  value: string;
  groups: { name?: string; value: string; index?: number }[];
};

export type RegexResult = {
  isValid: boolean;
  error?: string;
  matches: RegexMatchItem[];
  matchCount: number;
  executionTimeMs: number;
};

export type RegexPreset = {
  name: string;
  description: string;
  pattern: string;
  flags: string;
  sample: string;
};

export const REGEX_PRESETS: readonly RegexPreset[] = [
  {
    name: "Email",
    description: "Địa chỉ email chuẩn RFC 5322 cơ bản",
    pattern: "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}",
    flags: "g",
    sample: "Liên hệ: admin@it-tool-hub.vn hoặc support@google.com, invalid@email",
  },
  {
    name: "Số điện thoại Việt Nam",
    description: "Đầu số di động Việt Nam (03, 05, 07, 08, 09, +84)",
    pattern: "(?:\\+84|0)(?:3[2-9]|5[2689]|7[06-9]|8[1-9]|9\\d)\\d{7}",
    flags: "g",
    sample: "Số hotline: 0912345678, hoặc +84987654321. Số bàn: 0243123456 (không khớp di động).",
  },
  {
    name: "URL / Liên kết web",
    description: "Đường dẫn HTTP / HTTPS có domain và path",
    pattern: "https?:\\/\\/(?:www\\.)?[-a-zA-Z0-9@:%._\\+~#=]{1,256}\\.[a-zA-Z0-9()]{1,6}\\b(?:[-a-zA-Z0-9()@:%_\\+.~#?&\\/=]*)",
    flags: "gi",
    sample: "Truy cập https://it-tool-hub.vn/docs hoặc http://localhost:3000/api/health",
  },
  {
    name: "IPv4 Address",
    description: "Địa chỉ IP v4 (0.0.0.0 đến 255.255.255.255)",
    pattern: "(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)",
    flags: "g",
    sample: "Server 1: 192.168.1.1, Gateway: 10.0.0.254, DNS: 8.8.8.8, Sai: 999.1.1.1",
  },
  {
    name: "Mã màu Hex",
    description: "Mã màu CSS 3, 6 hoặc 8 ký tự hex (#fff, #ffffff, #ffffff80)",
    pattern: "#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b",
    flags: "g",
    sample: "Theme: #4f46e5 (chính), #10b981 (accent), #fff (nền), #00000080 (trong suốt)",
  },
  {
    name: "Ngày tháng (YYYY-MM-DD)",
    description: "Định dạng ngày tháng chuẩn ISO 8601",
    pattern: "\\b([0-9]{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])\\b",
    flags: "g",
    sample: "Ngày sinh: 1995-12-25, Ngày tạo: 2026-11-15, Sai: 2026-13-40",
  },
  {
    name: "Slug URL",
    description: "Chuỗi slug URL thân thiện (chữ thường, số và dấu gạch nối)",
    pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
    flags: "",
    sample: "huong-dan-lap-trinh-nextjs-2026",
  },
  {
    name: "Thẻ HTML",
    description: "Thẻ mở hoặc đóng HTML kèm thuộc tính",
    pattern: "<\\/?[a-zA-Z][a-zA-Z0-9:-]*(?:\\s+[^>]*)?>",
    flags: "g",
    sample: '<div class="card"><h2 id="title">Tiêu đề</h2><img src="pic.jpg" alt="ảnh" /><p>Nội dung</p></div>',
  },
];

export function testRegex(pattern: string, flags: string, text: string): RegexResult {
  if (!pattern) {
    return { isValid: true, matches: [], matchCount: 0, executionTimeMs: 0 };
  }

  const start = performance.now();
  try {
    const cleanFlags = Array.from(new Set(flags.split(""))).filter((f) => "gimsuy".includes(f)).join("");
    // Ensure global flag is included so we get all occurrences
    const globalFlags = cleanFlags.includes("g") ? cleanFlags : cleanFlags + "g";
    const re = new RegExp(pattern, globalFlags);

    const matches: RegexMatchItem[] = [];
    let match: RegExpExecArray | null;
    let iterations = 0;
    const maxIterations = 2000;

    while ((match = re.exec(text)) !== null && iterations < maxIterations) {
      iterations++;
      const groups: RegexMatchItem["groups"] = [];
      if (match.groups) {
        for (const [name, val] of Object.entries(match.groups)) {
          groups.push({ name, value: val ?? "" });
        }
      } else if (match.length > 1) {
        for (let i = 1; i < match.length; i++) {
          groups.push({ name: `Group ${i}`, value: match[i] ?? "" });
        }
      }

      matches.push({
        index: match.index,
        length: match[0].length,
        value: match[0],
        groups,
      });

      // Avoid infinite loop on zero-width match
      if (match.index === re.lastIndex) {
        re.lastIndex++;
      }
    }

    return {
      isValid: true,
      matches,
      matchCount: matches.length,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
    };
  } catch (e) {
    return {
      isValid: false,
      error: e instanceof Error ? e.message : "Biểu thức chính quy không hợp lệ.",
      matches: [],
      matchCount: 0,
      executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
    };
  }
}

export function replaceRegex(pattern: string, flags: string, text: string, replacement: string): { output: string; error?: string } {
  try {
    const cleanFlags = Array.from(new Set(flags.split(""))).filter((f) => "gimsuy".includes(f)).join("");
    const re = new RegExp(pattern, cleanFlags);
    return { output: text.replace(re, replacement) };
  } catch (e) {
    return { output: text, error: e instanceof Error ? e.message : "Lỗi thay thế." };
  }
}
