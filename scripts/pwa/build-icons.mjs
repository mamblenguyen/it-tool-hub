// Biểu tượng ứng dụng (PWA) của IT Tool Hub: lưới 2×2 ô công cụ trên nền chàm.
//   node scripts/pwa/build-icons.mjs
// Ghi các file SVG gốc; các file PNG được xuất từ SVG bằng trình duyệt headless (xem docs/PWA.md) và commit kèm.
//   public/icons/icon.svg          biểu tượng thường (bo góc, nền trong suốt ở góc)
//   public/icons/maskable.svg      biểu tượng "maskable" (tràn viền, nội dung trong vùng an toàn 80%) cho Android
//   src/app/icon.svg               favicon (Next.js tự thêm <link rel="icon">)
import fs from "node:fs";
import path from "node:path";

/** Bốn ô công cụ, mỗi ô một màu nhận diện + một ký hiệu đơn giản. */
function tiles(offset, size) {
  const gap = size * 0.08;
  const tile = (size - gap) / 2;
  const r = tile * 0.24;
  const at = (i) => ({ x: offset + (i % 2) * (tile + gap), y: offset + Math.floor(i / 2) * (tile + gap) });
  const s = tile / 120; // ký hiệu vẽ trên khung 120
  const glyph = [
    // tài liệu: các dòng chữ
    `<rect x="30" y="34" width="60" height="9" rx="4.5"/><rect x="30" y="56" width="46" height="9" rx="4.5"/><rect x="30" y="78" width="54" height="9" rx="4.5"/>`,
    // dịch: hai bong bóng
    `<path d="M24 32 h44 a8 8 0 0 1 8 8 v22 a8 8 0 0 1 -8 8 h-26 l-12 10 v-10 h-6 a8 8 0 0 1 -8 -8 v-22 a8 8 0 0 1 8 -8z"/><path d="M58 64 h30 a8 8 0 0 1 8 8 v16 a8 8 0 0 1 -8 8 h-4 v8 l-10 -8 h-16 a8 8 0 0 1 -8 -8z" opacity=".7"/>`,
    // giọng nói: sóng âm
    `<rect x="26" y="50" width="10" height="20" rx="5"/><rect x="44" y="34" width="10" height="52" rx="5"/><rect x="62" y="24" width="10" height="72" rx="5"/><rect x="80" y="40" width="10" height="40" rx="5"/>`,
    // công việc: dấu tích
    `<path d="M28 62 l20 20 l44 -44" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`,
  ];
  const colors = ["#38bdf8", "#2dd4bf", "#34d399", "#fbbf24"];
  return [0, 1, 2, 3]
    .map((i) => {
      const { x, y } = at(i);
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${tile.toFixed(1)}" height="${tile.toFixed(1)}" rx="${r.toFixed(1)}" fill="${colors[i]}"/>
  <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(4)})" fill="#fff">${glyph[i]}</g>`;
    })
    .join("\n  ");
}

const defs = `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#312e81"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs>`;

// biểu tượng thường: nền bo góc, ô chiếm ~62% cạnh
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${defs}
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  ${tiles(96, 320)}
</svg>
`;

// maskable: tràn viền (hệ điều hành tự cắt hình tròn / bo góc), nội dung trong vùng an toàn 80% ở giữa
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  ${defs}
  <rect width="512" height="512" fill="url(#bg)"/>
  ${tiles(136, 240)}
</svg>
`;

fs.mkdirSync(path.resolve("public/icons"), { recursive: true });
fs.writeFileSync(path.resolve("public/icons/icon.svg"), icon);
fs.writeFileSync(path.resolve("public/icons/maskable.svg"), maskable);
fs.writeFileSync(path.resolve("src/app/icon.svg"), icon);
console.log("wrote public/icons/icon.svg, public/icons/maskable.svg, src/app/icon.svg");
