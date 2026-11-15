// Sinh ảnh thumbnail (SVG, tự vẽ) cho thẻ công cụ ở trang chủ: public/thumbnails/<key>.svg
//   node scripts/thumbnails/build-thumbnails.mjs
// Mỗi ảnh dùng màu nhận diện của tool (registry `accent`) và hình minh hoạ đúng chức năng.
// 365 Word Quest có thumbnail riêng ở public/games/word-quest/thumbnail.svg.
import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("public/thumbnails");

/** Khung chung: nền chuyển màu, lưới chấm, bóng mờ, chú thích ở dưới. */
/** Ký tự đặc biệt của XML (vd. "&" trong "NGHE & ĐIỀN TỪ") phải được escape, nếu không SVG không hiển thị. */
const xml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function frame({ title: raw, from, to, glow }, body) {
  const title = xml(raw);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="${glow}" stop-opacity=".35"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
    <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#fff" opacity=".08"/></pattern>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity=".35"/></filter>
  </defs>
  <rect width="400" height="200" fill="url(#bg)"/>
  <rect width="400" height="200" fill="url(#dots)"/>
  <rect width="400" height="200" fill="url(#glow)"/>
  <g filter="url(#shadow)">
${body}
  </g>
  <text x="200" y="190" text-anchor="middle" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="13" font-weight="800" letter-spacing="3" fill="#fff" opacity=".85">${title}</text>
</svg>
`;
}

const line = (x, y, w, color = "#cbd5e1", h = 5, op = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${color}" opacity="${op}"/>`;
const pill = (x, y, label, color) => `<rect x="${x}" y="${y}" width="44" height="16" rx="4" fill="${color}"/><text x="${x + 22}" y="${y + 12}" text-anchor="middle" font-family="Consolas, monospace" font-size="10" font-weight="800" fill="#fff">${label}</text>`;

const THUMBS = {
  docs: {
    title: "TÀI LIỆU API",
    from: "#0b1a3a", to: "#1d4ed8", glow: "#60a5fa",
    body: `
    <rect x="70" y="22" width="150" height="148" rx="10" fill="#f8fafc"/>
    <rect x="70" y="22" width="150" height="26" rx="10" fill="#dbeafe"/><rect x="70" y="38" width="150" height="10" fill="#dbeafe"/>
    ${line(84, 31, 70, "#1d4ed8", 8)}
    ${line(84, 60, 120)}${line(84, 72, 100)}${line(84, 84, 112)}
    <rect x="84" y="98" width="122" height="58" rx="6" fill="#0f172a"/>
    <text x="92" y="116" font-family="Consolas, monospace" font-size="10" fill="#93c5fd">{</text>
    <text x="100" y="130" font-family="Consolas, monospace" font-size="10" fill="#fca5a5">"id": <tspan fill="#86efac">42</tspan>,</text>
    <text x="100" y="144" font-family="Consolas, monospace" font-size="10" fill="#fca5a5">"name": <tspan fill="#fde68a">"Hub"</tspan></text>
    <rect x="236" y="34" width="110" height="126" rx="10" fill="#0f172a" opacity=".85"/>
    ${pill(248, 46, "GET", "#16a34a")}${line(298, 52, 38, "#94a3b8")}
    ${pill(248, 74, "POST", "#2563eb")}${line(298, 80, 32, "#94a3b8")}
    ${pill(248, 102, "PUT", "#d97706")}${line(298, 108, 40, "#94a3b8")}
    ${pill(248, 130, "DEL", "#dc2626")}${line(298, 136, 28, "#94a3b8")}`,
  },
  tasks: {
    title: "CÔNG VIỆC",
    from: "#1e1033", to: "#6d28d9", glow: "#c4b5fd",
    body: [["Cần làm", "#94a3b8", 3], ["Đang làm", "#f59e0b", 2], ["Hoàn thành", "#10b981", 2]]
      .map(([label, color, n], i) => {
        const x = 52 + i * 104;
        const cards = Array.from({ length: n }, (_, k) => `<rect x="${x + 8}" y="${54 + k * 38}" width="84" height="30" rx="6" fill="#fff"/><rect x="${x + 8}" y="${54 + k * 38}" width="4" height="30" rx="2" fill="${color}"/>${line(x + 18, 62 + k * 38, 60, "#475569", 4)}${line(x + 18, 72 + k * 38, 40, "#cbd5e1", 4)}<circle cx="${x + 82}" cy="${74 + k * 38}" r="4" fill="${color}"/>`).join("");
        return `<rect x="${x}" y="24" width="100" height="148" rx="10" fill="#ffffff" opacity=".14"/><circle cx="${x + 14}" cy="38" r="4" fill="${color}"/><text x="${x + 24}" y="42" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" fill="#fff">${label}</text>${cards}`;
      })
      .join("\n    "),
  },
  voice: {
    title: "GIỌNG NÓI",
    from: "#022c22", to: "#047857", glow: "#6ee7b7",
    body: `
    <rect x="72" y="40" width="44" height="76" rx="22" fill="#ecfdf5"/>
    <path d="M60 96 Q60 132 94 132 Q128 132 128 96" fill="none" stroke="#ecfdf5" stroke-width="6" stroke-linecap="round"/>
    <rect x="91" y="132" width="6" height="18" fill="#ecfdf5"/><rect x="74" y="148" width="40" height="6" rx="3" fill="#ecfdf5"/>
    ${[18, 34, 52, 70, 44, 26, 58, 76, 40, 22, 48, 30, 14].map((h, i) => `<rect x="${150 + i * 10}" y="${96 - h / 2}" width="6" height="${h}" rx="3" fill="#6ee7b7" opacity="${0.55 + (i % 3) * 0.15}"/>`).join("")}
    <path d="M286 44 H352 Q362 44 362 54 V96 Q362 106 352 106 H306 L292 120 L294 106 H286 Q276 106 276 96 V54 Q276 44 286 44 Z" fill="#fff"/>
    ${line(288, 58, 60, "#047857")}${line(288, 72, 48, "#94a3b8")}${line(288, 86, 56, "#94a3b8")}`,
  },
  "project-analyzer": {
    title: "PHÂN TÍCH DỰ ÁN",
    from: "#042f3a", to: "#0e7490", glow: "#67e8f9",
    body: `
    <rect x="44" y="28" width="132" height="140" rx="10" fill="#0f172a" opacity=".9"/>
    ${[["src", 0, "#fbbf24"], ["app", 1, "#fbbf24"], ["page.tsx", 2, "#60a5fa"], ["api", 1, "#fbbf24"], ["route.ts", 2, "#60a5fa"], ["prisma", 0, "#fbbf24"], ["package.json", 0, "#86efac"]]
      .map(([name, depth, color], i) => `<rect x="${58 + depth * 14}" y="${44 + i * 17}" width="9" height="8" rx="1.5" fill="${color}"/><text x="${72 + depth * 14}" y="${52 + i * 17}" font-family="Consolas, monospace" font-size="10" fill="#e2e8f0">${name}</text>`)
      .join("")}
    <line x1="268" y1="58" x2="226" y2="112" stroke="#67e8f9" stroke-width="2"/><line x1="268" y1="58" x2="312" y2="112" stroke="#67e8f9" stroke-width="2"/>
    <line x1="226" y1="112" x2="250" y2="152" stroke="#67e8f9" stroke-width="2"/><line x1="312" y1="112" x2="290" y2="152" stroke="#67e8f9" stroke-width="2"/><line x1="312" y1="112" x2="348" y2="150" stroke="#67e8f9" stroke-width="2"/>
    <circle cx="268" cy="58" r="16" fill="#ecfeff"/><text x="268" y="62" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" font-weight="800" fill="#0e7490">APP</text>
    <circle cx="226" cy="112" r="12" fill="#a5f3fc"/><circle cx="312" cy="112" r="12" fill="#a5f3fc"/>
    <circle cx="250" cy="152" r="9" fill="#22d3ee"/><circle cx="290" cy="152" r="9" fill="#22d3ee"/><circle cx="348" cy="150" r="9" fill="#22d3ee"/>`,
  },
  "image-studio": {
    title: "XỬ LÝ ẢNH",
    from: "#3b0a24", to: "#be185d", glow: "#f9a8d4",
    body: `
    <rect x="70" y="26" width="190" height="140" rx="8" fill="#fdf2f8"/>
    <rect x="80" y="36" width="170" height="120" rx="4" fill="#38bdf8"/>
    <circle cx="214" cy="66" r="14" fill="#fde047"/>
    <path d="M80 156 L130 92 L162 128 L190 102 L250 156 Z" fill="#16a34a"/><path d="M80 156 L130 92 L150 116 L110 156 Z" fill="#15803d"/>
    <path d="M92 44 H76 V60 M238 44 H254 V60 M92 148 H76 V132 M238 148 H254 V132" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="280" y="40" width="80" height="112" rx="10" fill="#0f172a" opacity=".85"/>
    ${[["#f472b6", 46], ["#fbbf24", 26], ["#60a5fa", 58]].map(([c, v], i) => `${line(292, 62 + i * 30, 56, "#475569", 4)}<rect x="292" y="${62 + i * 30}" width="${v}" height="4" rx="2" fill="${c}"/><circle cx="${292 + v}" cy="${64 + i * 30}" r="5" fill="#fff"/>`).join("")}`,
  },
  "pdf-to-word": {
    title: "PDF → WORD",
    from: "#3a1d03", to: "#b45309", glow: "#fcd34d",
    body: `
    <path d="M70 28 H150 L180 58 V166 H70 Z" fill="#fff7ed"/><path d="M150 28 V58 H180" fill="#fed7aa"/>
    <rect x="70" y="120" width="70" height="26" rx="4" fill="#dc2626"/><text x="105" y="138" text-anchor="middle" font-family="Segoe UI, Arial" font-size="14" font-weight="900" fill="#fff">PDF</text>
    ${line(84, 72, 80, "#94a3b8")}${line(84, 84, 66, "#94a3b8")}${line(84, 96, 74, "#94a3b8")}
    <path d="M196 96 H232" stroke="#fde68a" stroke-width="8" stroke-linecap="round"/><path d="M224 82 L242 96 L224 110" fill="none" stroke="#fde68a" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M254 28 H334 L364 58 V166 H254 Z" fill="#eff6ff"/><path d="M334 28 V58 H364" fill="#bfdbfe"/>
    <rect x="254" y="120" width="76" height="26" rx="4" fill="#2563eb"/><text x="292" y="138" text-anchor="middle" font-family="Segoe UI, Arial" font-size="14" font-weight="900" fill="#fff">DOCX</text>
    ${line(268, 72, 80, "#1e3a8a")}${line(268, 84, 66, "#93c5fd")}${line(268, 96, 74, "#93c5fd")}`,
  },
  "doc-compare": {
    title: "SO SÁNH TÀI LIỆU",
    from: "#151a4a", to: "#4338ca", glow: "#a5b4fc",
    body: `
    <rect x="58" y="26" width="132" height="142" rx="8" fill="#fff"/>
    ${line(72, 42, 100, "#94a3b8")}<rect x="68" y="56" width="112" height="14" rx="3" fill="#fee2e2"/>${line(72, 61, 84, "#dc2626")}<line x1="72" y1="63" x2="156" y2="63" stroke="#dc2626" stroke-width="1.5"/>
    ${line(72, 82, 96, "#94a3b8")}${line(72, 96, 104, "#94a3b8")}<rect x="68" y="110" width="112" height="14" rx="3" fill="#fee2e2"/>${line(72, 115, 70, "#dc2626")}
    ${line(72, 136, 90, "#94a3b8")}${line(72, 150, 60, "#94a3b8")}
    <rect x="210" y="26" width="132" height="142" rx="8" fill="#fff"/>
    ${line(224, 42, 100, "#94a3b8")}<rect x="220" y="56" width="112" height="14" rx="3" fill="#dcfce7"/>${line(224, 61, 92, "#16a34a")}
    ${line(224, 82, 96, "#94a3b8")}${line(224, 96, 104, "#94a3b8")}<rect x="220" y="110" width="112" height="14" rx="3" fill="#dcfce7"/>${line(224, 115, 80, "#16a34a")}
    ${line(224, 136, 90, "#94a3b8")}${line(224, 150, 60, "#94a3b8")}
    <circle cx="200" cy="97" r="17" fill="#4338ca" stroke="#fff" stroke-width="3"/><path d="M192 92 H208 M204 87 L209 92 L204 97 M208 102 H192 M196 97 L191 102 L196 107" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  "translate-studio": {
    title: "365 TRANSLATE STUDIO",
    from: "#042f2e", to: "#0f766e", glow: "#5eead4",
    body: `
    <rect x="56" y="30" width="150" height="128" rx="14" fill="#0f172a" opacity=".85"/>
    <path d="M72 48 V40 H82 M190 48 V40 H180 M72 140 V148 H82 M190 140 V148 H180" stroke="#5eead4" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="80" y="74" width="102" height="40" rx="6" fill="#f8fafc"/><text x="131" y="101" text-anchor="middle" font-family="Georgia, serif" font-size="20" font-weight="700" fill="#0f172a">Hello</text>
    <path d="M222 94 H258" stroke="#5eead4" stroke-width="6" stroke-linecap="round"/><path d="M250 84 L262 94 L250 104" fill="none" stroke="#5eead4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M282 60 H354 Q364 60 364 70 V116 Q364 126 354 126 H306 L292 140 L294 126 H282 Q272 126 272 116 V70 Q272 60 282 60 Z" fill="#ccfbf1"/>
    <text x="318" y="99" text-anchor="middle" font-family="Georgia, serif" font-size="15" font-weight="700" fill="#134e4a">Xin chào</text>
    <circle cx="190" cy="40" r="5" fill="#f87171"/>`,
  },
  "ai-image-studio": {
    title: "AI IMAGE STUDIO",
    from: "#2a0a3d", to: "#a21caf", glow: "#f0abfc",
    body: `
    <rect x="40" y="52" width="132" height="86" rx="12" fill="#0f172a" opacity=".88"/>
    <text x="54" y="76" font-family="Consolas, monospace" font-size="10" font-weight="700" fill="#f0abfc">prompt</text>
    ${line(54, 86, 104, "#e2e8f0")}${line(54, 98, 86, "#e2e8f0")}${line(54, 110, 96, "#94a3b8", 5, 0.8)}
    <rect x="54" y="120" width="52" height="11" rx="5.5" fill="#d946ef"/><text x="80" y="128.5" text-anchor="middle" font-family="Segoe UI, Arial" font-size="7.5" font-weight="800" fill="#fff">GENERATE</text>
    <path d="M184 95 H214" stroke="#f0abfc" stroke-width="6" stroke-linecap="round"/><path d="M206 85 L218 95 L206 105" fill="none" stroke="#f0abfc" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="230" y="30" width="132" height="132" rx="14" fill="#fdf4ff"/>
    <rect x="240" y="40" width="112" height="112" rx="8" fill="#38bdf8"/>
    <circle cx="322" cy="66" r="13" fill="#fde047"/>
    <path d="M240 128 L276 84 L302 116 L318 98 L352 136 V144 Q352 152 344 152 H248 Q240 152 240 144 Z" fill="#7c3aed"/>
    <path d="M240 152 L240 136 Q270 126 296 140 T352 134 V144 Q352 152 344 152 Z" fill="#c026d3"/>
    <path d="M226 38 l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 Z" fill="#fff"/>
    <path d="M366 140 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 Z" fill="#fde047"/>`,
  },
  "speed-typing": {
    title: "LUYỆN GÕ PHÍM",
    from: "#082f3e", to: "#0891b2", glow: "#67e8f9",
    body: `
    <path d="M130 92 A70 70 0 0 1 270 92" fill="none" stroke="#ffffff" stroke-opacity=".2" stroke-width="12" stroke-linecap="round"/>
    <path d="M130 92 A70 70 0 0 1 249.5 42.5" fill="none" stroke="#67e8f9" stroke-width="12" stroke-linecap="round"/>
    <text x="200" y="78" text-anchor="middle" font-family="Segoe UI, Arial" font-size="30" font-weight="900" fill="#fff">86</text>
    <text x="200" y="94" text-anchor="middle" font-family="Segoe UI, Arial" font-size="10" font-weight="800" letter-spacing="2" fill="#a5f3fc">WPM</text>
    ${["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row, r) => row.split("").map((k, i) => {
      const x = 92 + r * 10 + i * 22;
      const hot = "TYPE".includes(k);
      return `<rect x="${x}" y="${108 + r * 22}" width="19" height="19" rx="4" fill="${hot ? "#67e8f9" : "#f1f5f9"}"/><text x="${x + 9.5}" y="${121 + r * 22}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="9" font-weight="800" fill="#0f172a">${k}</text>`;
    }).join("")).join("")}`,
  },
  "listen-fill": {
    title: "NGHE & ĐIỀN TỪ",
    from: "#24113f", to: "#7c3aed", glow: "#c4b5fd",
    body: `
    <path d="M60 104 Q60 40 116 40 Q172 40 172 104" fill="none" stroke="#ede9fe" stroke-width="10" stroke-linecap="round"/>
    <rect x="48" y="96" width="30" height="50" rx="12" fill="#ede9fe"/><rect x="154" y="96" width="30" height="50" rx="12" fill="#ede9fe"/>
    ${[12, 24, 36, 20, 30, 14].map((h, i) => `<rect x="${92 + i * 9}" y="${121 - h / 2}" width="5" height="${h}" rx="2.5" fill="#c4b5fd"/>`).join("")}
    <rect x="200" y="60" width="164" height="70" rx="12" fill="#fff"/>
    <text x="214" y="90" font-family="Georgia, serif" font-size="17" fill="#1e1b4b">I <tspan font-weight="700">drink</tspan></text>
    <rect x="284" y="76" width="54" height="20" rx="4" fill="#ede9fe" stroke="#7c3aed" stroke-width="2" stroke-dasharray="5 3"/>
    <text x="214" y="118" font-family="Georgia, serif" font-size="17" fill="#1e1b4b">every morning.</text>`,
  },
  admin: {
    title: "QUẢN TRỊ HUB",
    from: "#2a2007", to: "#a16207", glow: "#fde68a",
    body: `
    <path d="M110 30 L160 46 V96 Q160 136 110 160 Q60 136 60 96 V46 Z" fill="#fef3c7"/>
    <path d="M90 96 L106 112 L134 80" fill="none" stroke="#a16207" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="188" y="36" width="170" height="124" rx="12" fill="#0f172a" opacity=".85"/>
    ${[["#60a5fa", true], ["#f472b6", true], ["#34d399", false]].map(([c, on], i) => `<circle cx="210" cy="${64 + i * 36}" r="11" fill="${c}"/><circle cx="210" cy="${60 + i * 36}" r="4" fill="#fff"/><path d="M203 ${71 + i * 36} Q210 ${64 + i * 36} 217 ${71 + i * 36}" fill="#fff"/>${line(230, 58 + i * 36, 60, "#e2e8f0")}${line(230, 68 + i * 36, 40, "#64748b", 4)}<rect x="306" y="${55 + i * 36}" width="36" height="18" rx="9" fill="${on ? "#facc15" : "#475569"}"/><circle cx="${on ? 333 : 315}" cy="${64 + i * 36}" r="7" fill="#fff"/>`).join("")}`,
  },
};

fs.mkdirSync(OUT, { recursive: true });
for (const [key, t] of Object.entries(THUMBS)) {
  fs.writeFileSync(path.join(OUT, `${key}.svg`), frame(t, t.body));
}
console.log(`wrote ${Object.keys(THUMBS).length} thumbnails → ${OUT}`);
