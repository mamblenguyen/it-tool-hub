// Sinh ảnh nền "hacker" cho lịch: mưa ký tự kiểu Matrix, mặt trăng neon xẻ rãnh, đường chân trời lưới 3D,
// thành phố về đêm, HUD terminal. Có seed cố định nên chạy lại cho đúng ảnh cũ.
//   node scripts/calendar/make-wallpaper.mjs            → public/wallpapers/hacker-calendar.svg
// PNG 4K: chụp file SVG bằng Chrome headless (xem README trong thư mục desktop/ hoặc lệnh trong PR).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const W = 1920;
const H = 1080;
const HORIZON = 690;
const MOON_Y = 440;
const out = path.resolve(process.argv[2] ?? "public/wallpapers/hacker-calendar.svg");

// PRNG có seed (mulberry32)
let seed = 0x5eed1234;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + rand() * (b - a);
const pick = (list) => list[Math.floor(rand() * list.length)];
const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789ABCDEF{}[]<>/\\=+*;:$#%";
const glyph = () => GLYPHS[Math.floor(rand() * GLYPHS.length)];

const parts = [];
const add = (s) => parts.push(s);

add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Hình nền hacker cho Lịch Desktop">`);

// ---------- defs ----------
add(`<defs>
  <radialGradient id="sky" cx="50%" cy="58%" r="75%"><stop offset="0" stop-color="#042a1d"/><stop offset="0.45" stop-color="#021510"/><stop offset="1" stop-color="#000403"/></radialGradient>
  <linearGradient id="rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00ff9c" stop-opacity="0"/><stop offset="0.7" stop-color="#00ff9c" stop-opacity="0.55"/><stop offset="1" stop-color="#7dffc9" stop-opacity="1"/></linearGradient>
  <linearGradient id="moon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6ffe0"/><stop offset="0.35" stop-color="#00ff9c"/><stop offset="1" stop-color="#0891b2"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#021a12" stop-opacity="0.96"/><stop offset="1" stop-color="#000302" stop-opacity="1"/></linearGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00ff9c" stop-opacity="0"/><stop offset="1" stop-color="#00ff9c" stop-opacity="0.22"/></linearGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="72%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.78"/></radialGradient>
  <radialGradient id="cornerL" cx="6%" cy="0%" r="42%"><stop offset="0" stop-color="#22d3ee" stop-opacity="0.16"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient>
  <radialGradient id="cornerR" cx="96%" cy="0%" r="44%"><stop offset="0" stop-color="#00ff9c" stop-opacity="0.14"/><stop offset="1" stop-color="#00ff9c" stop-opacity="0"/></radialGradient>
  <linearGradient id="logBack" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.72"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="hexBack" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="glowSm" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="blurFar"><feGaussianBlur stdDeviation="1.1"/></filter>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.4" fill="#000" opacity="0.2"/></pattern>
  <mask id="moonMask"><rect width="${W}" height="${H}" fill="#fff"/>${[0, 1, 2, 3, 4, 5, 6, 7]
    .map((i) => `<rect x="700" y="${r1(MOON_Y + 6 + i * 24 + i * i * 1.2)}" width="520" height="${r1(2 + i * 1.7)}" fill="#000"/>`)
    .join("")}</mask>
</defs>`);

// ---------- nền ----------
add(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
// vệt sáng lạnh ở hai góc trên
add(`<rect width="${W}" height="${H}" fill="url(#cornerL)"/>`);
add(`<rect width="${W}" height="${H}" fill="url(#cornerR)"/>`);

// ---------- mưa ký tự (xa → gần) ----------
const columns = [];
for (let i = 0; i < 118; i++) {
  const depth = rand(); // 0 = xa, 1 = gần
  columns.push({ x: r1(i * (W / 118) + between(0, 10)), depth });
}
columns.sort((a, b) => a.depth - b.depth);
for (const { x, depth } of columns) {
  const size = depth < 0.4 ? 11 : depth < 0.8 ? 15 : 20;
  const len = Math.floor(between(8, 36));
  const bottom = between(120, HORIZON + 40);
  const step = size * 1.18;
  const chars = Array.from({ length: len }, glyph);
  const opacity = r1(0.16 + depth * 0.7);
  const blur = depth < 0.3 ? ' filter="url(#blurFar)"' : "";
  const top = bottom - step * len;
  add(
    `<text x="${x}" y="${r1(top)}" font-family="'MS Gothic','Yu Gothic','Consolas','Menlo',monospace" font-size="${size}" fill="url(#rain)" opacity="${opacity}"${blur}>` +
      chars.map((c, k) => `<tspan x="${x}" dy="${k === 0 ? 0 : r1(step)}">${esc(c)}</tspan>`).join("") +
      `</text>`,
  );
  if (depth > 0.55) {
    // đầu cột sáng trắng
    add(`<text x="${x}" y="${r1(bottom)}" font-family="'MS Gothic','Consolas',monospace" font-size="${size}" fill="#e6fff5" opacity="${r1(opacity + 0.15)}">${esc(glyph())}</text>`);
  }
}

// ---------- mặt trăng neon ----------
add(`<circle cx="960" cy="${MOON_Y}" r="250" fill="#00ff9c" opacity="0.14" filter="url(#glow)"/>`);
add(`<circle cx="960" cy="${MOON_Y}" r="188" fill="url(#moon)" mask="url(#moonMask)"/>`);
add(`<circle cx="960" cy="${MOON_Y}" r="206" fill="none" stroke="#00ff9c" stroke-opacity="0.45" stroke-width="1.5"/>`);
add(`<circle cx="960" cy="${MOON_Y}" r="232" fill="none" stroke="#22d3ee" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="3 9"/>`);

// ---------- thành phố ----------
function skyline(minH, maxH, fill, windowsOn, edge) {
  let x = -20;
  const g = [];
  while (x < W + 20) {
    const w = Math.floor(between(34, 96));
    const h = Math.floor(between(minH, maxH));
    const y = HORIZON - h;
    g.push(`<rect x="${x}" y="${y}" width="${w}" height="${h + 2}" fill="${fill}"${edge ? ` stroke="#00ff9c" stroke-opacity="0.18"` : ""}/>`);
    if (windowsOn) {
      for (let wy = y + 10; wy < HORIZON - 8; wy += 11) {
        for (let wx = x + 7; wx < x + w - 8; wx += 10) {
          if (rand() < 0.2) g.push(`<rect x="${wx}" y="${wy}" width="4" height="5" fill="${pick(["#00ff9c", "#22d3ee", "#7dffc9", "#ffb020"])}" opacity="${r1(between(0.45, 0.95))}"/>`);
        }
      }
    }
    if (h > maxH * 0.82 && rand() < 0.7) {
      const ax = x + w / 2;
      g.push(`<line x1="${ax}" y1="${y}" x2="${ax}" y2="${y - 34}" stroke="#00ff9c" stroke-opacity="0.5"/>`);
      g.push(`<circle cx="${ax}" cy="${y - 36}" r="2.4" fill="#ff4d6d"/>`);
      g.push(`<circle cx="${ax}" cy="${y - 36}" r="7" fill="#ff4d6d" opacity="0.4" filter="url(#glowSm)"/>`);
    }
    x += w + Math.floor(between(0, 6));
  }
  return g.join("");
}
add(`<g opacity="0.85">${skyline(50, 190, "#01140e", false, false)}</g>`);
add(`<g>${skyline(80, 330, "#000d09", true, true)}</g>`);
add(`<rect x="0" y="${HORIZON - 120}" width="${W}" height="120" fill="url(#haze)"/>`);

// ---------- mặt sàn lưới 3D ----------
add(`<rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="url(#floor)"/>`);
const floorLines = [];
const FLOOR_H = H - HORIZON;
for (let k = -26; k <= 26; k++) {
  floorLines.push(`<line x1="960" y1="${HORIZON}" x2="${960 + k * 150}" y2="${H}" stroke="#22d3ee" stroke-opacity="${r1(0.12 + 0.5 * (1 - Math.abs(k) / 28))}" stroke-width="1.2"/>`);
}
const ROWS = 17;
for (let j = 1; j <= ROWS; j++) {
  const t = j / ROWS;
  const y = r1(HORIZON + FLOOR_H * Math.pow(t, 2.1));
  floorLines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#00ff9c" stroke-opacity="${r1(0.1 + 0.55 * t)}" stroke-width="${r1(0.8 + t * 1.2)}"/>`);
}
add(`<g filter="url(#glow)" opacity="0.8">${floorLines.join("")}</g>`);
add(`<g>${floorLines.join("")}</g>`);
add(`<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="#00ff9c" stroke-width="2" stroke-opacity="0.9"/>`);
add(`<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="#00ff9c" stroke-width="8" stroke-opacity="0.3" filter="url(#glowSm)"/>`);

// ---------- glitch ----------
for (let i = 0; i < 7; i++) {
  const y = r1(between(60, HORIZON - 40));
  add(`<rect x="${r1(between(0, W - 400))}" y="${y}" width="${r1(between(120, 520))}" height="${r1(between(2, 7))}" fill="${pick(["#22d3ee", "#ff2bd6", "#00ff9c"])}" opacity="${r1(between(0.07, 0.16))}"/>`);
}

// ---------- HUD ----------
const MONO = `font-family="'Consolas','Menlo','Courier New',monospace"`;
const log = [
  ["#00ff9c", "root@hub:~# ./calendar --daemon --theme=hacker"],
  ["#7dffc9", "[ OK ] loading lunar_calendar.so ........ vn-utc+7"],
  ["#7dffc9", "[ OK ] mounting /notes ................... localStorage"],
  ["#7dffc9", "[ OK ] scheduler: 15s tick ............... armed"],
  ["#ffb020", "[WARN] reminders: 3 pending for today"],
  ["#22d3ee", "[ .. ] syncing sun_longitude, new_moon ..."],
  ["#00ff9c", "access granted. welcome back, operator_"],
];
add(`<rect x="0" y="52" width="760" height="190" fill="url(#logBack)"/>`);
add(`<rect x="${W - 360}" y="60" width="360" height="190" fill="url(#hexBack)"/>`);
add(`<g ${MONO} font-size="15">${log.map(([c, t], i) => `<text x="64" y="${96 + i * 24}" fill="${c}" opacity="0.8">${esc(t)}</text>`).join("")}</g>`);
// hex dump bên phải
const hex = Array.from({ length: 9 }, (_, r) => `${(0x4a00 + r * 16).toString(16).toUpperCase().padStart(4, "0")}  ${Array.from({ length: 8 }, () => Math.floor(rand() * 256).toString(16).toUpperCase().padStart(2, "0")).join(" ")}`);
add(`<g ${MONO} font-size="13" text-anchor="end">${hex.map((t, i) => `<text x="${W - 64}" y="${96 + i * 20}" fill="#00ff9c" opacity="${r1(0.62 - i * 0.045)}">${t}</text>`).join("")}</g>`);
// góc khung
const b = 48;
const L = 70;
const corner = (x, y, dx, dy) => `<path d="M${x} ${y + dy * L} V${y} H${x + dx * L}" fill="none" stroke="#00ff9c" stroke-width="2.5" stroke-opacity="0.85"/>`;
add(`<g>${corner(b, b, 1, 1)}${corner(W - b, b, -1, 1)}${corner(b, H - b, 1, -1)}${corner(W - b, H - b, -1, -1)}</g>`);
// thước chia độ dọc hai bên
const ticks = [];
for (let i = 0; i < 40; i++) {
  const y = 170 + i * 21;
  const long = i % 5 === 0;
  ticks.push(`<line x1="${b}" y1="${y}" x2="${b + (long ? 16 : 8)}" y2="${y}" stroke="#00ff9c" stroke-opacity="0.45"/>`);
  ticks.push(`<line x1="${W - b}" y1="${y}" x2="${W - b - (long ? 16 : 8)}" y2="${y}" stroke="#00ff9c" stroke-opacity="0.45"/>`);
}
add(`<g>${ticks.join("")}</g>`);
// dòng chữ lớn dưới cùng
add(`<text x="${b + 18}" y="${H - b - 20}" ${MONO} font-size="34" font-weight="700" fill="#00ff9c" letter-spacing="6" filter="url(#glowSm)" opacity="0.9">IT_TOOL_HUB</text>`);
add(`<text x="${b + 18}" y="${H - b - 20}" ${MONO} font-size="34" font-weight="700" fill="#c8ffe3" letter-spacing="6">IT_TOOL_HUB</text>`);
add(`<text x="${b + 18}" y="${H - b + 2}" ${MONO} font-size="14" fill="#22d3ee" letter-spacing="4" opacity="0.85">// CALENDAR.EXE  ·  LUNAR + SOLAR  ·  ONLINE</text>`);
add(`<text x="${W - b - 18}" y="${H - b - 6}" ${MONO} font-size="16" fill="#00ff9c" text-anchor="end" letter-spacing="3" opacity="0.85">ACCESS GRANTED ▮</text>`);

// ---------- scanline + vignette ----------
add(`<rect width="${W}" height="${H}" fill="url(#scan)"/>`);
add(`<rect width="${W}" height="${H}" fill="url(#vignette)"/>`);
add(`</svg>`);

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, parts.join("\n"));
console.log(`Đã ghi ${out} (${Math.round(parts.join("\n").length / 1024)} KB)`);
