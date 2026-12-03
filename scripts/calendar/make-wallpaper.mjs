// Sinh ảnh nền cho các theme của Lịch (mỗi theme một cảnh riêng, cùng bộ khung HUD):
//   node scripts/calendar/make-wallpaper.mjs            → tất cả theme vào public/wallpapers/
//   node scripts/calendar/make-wallpaper.mjs cyberpunk  → chỉ một theme
// Mỗi ảnh có seed cố định nên chạy lại cho đúng ảnh cũ. Bảng màu ở đây phải khớp src/modules/calendar/themes.ts.
// PNG 4K: chụp file SVG bằng Chrome headless (`--screenshot --window-size=3840,2160`).
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildScene, SCENE_THEMES } from "./scenes.mjs";

const W = 1920;
const H = 1080;
const HORIZON = 690;
const MOON_Y = 440;

/**
 * pal: bg0..2 = bầu trời (giữa → rìa), a = màu chính, b = màu phụ, c = cảnh báo, d = nguy hiểm, soft = a nhạt, hi = gần trắng,
 *      m0/m1/m2 = gradient mặt trăng/mặt trời, bl0/bl1 = tòa nhà xa/gần, f0/f1 = mặt sàn.
 * moon: slit (xẻ rãnh) | stripe (mặt trời synthwave) | blood (đĩa đỏ + vòng) | radar | moon (trăng nhỏ)
 * horizon: city | mountains ; floor: grid | water ; rain: mưa ký tự ; stars ; aurora
 */
const THEMES = [
  {
    id: "matrix", file: "hacker-calendar.svg", label: "Hình nền hacker cho Lịch Desktop", seed: 0x5eed1234,
    pal: { bg0: "#042a1d", bg1: "#021510", bg2: "#000403", a: "#00ff9c", b: "#22d3ee", c: "#ffb020", d: "#ff4d6d", soft: "#7dffc9", hi: "#e6fff5", m0: "#b6ffe0", m1: "#00ff9c", m2: "#0891b2", bl0: "#01140e", bl1: "#000d09", f0: "#021a12", f1: "#000302", glitch: ["#22d3ee", "#ff2bd6", "#00ff9c"] },
    moon: "slit", horizon: "city", floor: "grid", rain: true, stars: false, aurora: false,
    glyphs: "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789ABCDEF{}[]<>/\\=+*;:$#%",
    log: ["root@hub:~# ./calendar --daemon --theme=hacker", "[ OK ] loading lunar_calendar.so ........ vn-utc+7", "[ OK ] mounting /notes ................... localStorage", "[ OK ] scheduler: 15s tick ............... armed", "[WARN] reminders: 3 pending for today", "[ .. ] syncing sun_longitude, new_moon ...", "access granted. welcome back, operator_"],
    tag: "// CALENDAR.EXE  ·  LUNAR + SOLAR  ·  ONLINE", status: "ACCESS GRANTED ▮",
  },
  {
    id: "cyberpunk", file: "calendar-cyberpunk.svg", label: "Hình nền Cyberpunk cho Lịch", seed: 0x2077c0de,
    pal: { bg0: "#2a0a3a", bg1: "#12041d", bg2: "#040109", a: "#fcee0a", b: "#00f0ff", c: "#ff2bd6", d: "#ff003c", soft: "#fff7a1", hi: "#fffde0", m0: "#fff7a1", m1: "#ff2bd6", m2: "#7b2cff", bl0: "#12041d", bl1: "#0a0212", f0: "#1a0626", f1: "#05010a", glitch: ["#00f0ff", "#ff2bd6", "#fcee0a"] },
    moon: "slit", horizon: "city", floor: "grid", rain: true, stars: false, aurora: false,
    glyphs: "電脳街夜雨光闇影零壱弐参01<>/\\|=+-_#@%&",
    log: ["V@nightcity:~$ ./netrunner --jack-in", "[ OK ] ICE breaker v2.0.77 ............ loaded", "[ OK ] ghost protocol ................. active", "[ OK ] neural link: 15s tick .......... synced", "[WARN] corpo trace detected: 3 pings", "[ .. ] rerouting through 7 proxies ...", "wake the f*** up, samurai_"],
    tag: "// CALENDAR.EXE  ·  NIGHT CITY  ·  2077", status: "JACKED IN ▮",
  },
  {
    id: "synthwave", file: "calendar-synthwave.svg", label: "Hình nền Synthwave cho Lịch", seed: 0x1984a11a,
    pal: { bg0: "#3b0a52", bg1: "#190530", bg2: "#06010f", a: "#ff3cac", b: "#7df9ff", c: "#ffb347", d: "#ff4d6d", soft: "#ffc2e6", hi: "#fff0fa", m0: "#fff3a8", m1: "#ff8a3d", m2: "#ff2bd6", bl0: "#1b0636", bl1: "#10031f", f0: "#1c0634", f1: "#06010f", glitch: ["#7df9ff", "#ff3cac", "#ffb347"] },
    moon: "stripe", horizon: "mountains", floor: "grid", rain: false, stars: true, aurora: false,
    glyphs: "",
    log: ["neo@retro:~$ ./outrun --speed=88mph", "[ OK ] flux capacitor ................. charged", "[ OK ] cassette deck .................. spinning", "[ OK ] sunset engine: 15s tick ........ cruising", "[WARN] 3 reminders on the horizon", "[ .. ] tuning synth_lead_01 ...", "keep driving into the night_"],
    tag: "// CALENDAR.EXE  ·  1984  ·  OUTRUN", status: "CRUISING ▮",
  },
  {
    id: "amber", file: "calendar-amber.svg", label: "Hình nền Amber CRT cho Lịch", seed: 0xa4b3c2d1,
    pal: { bg0: "#2e1a02", bg1: "#150a01", bg2: "#050200", a: "#ffb000", b: "#ff7a00", c: "#ffd86b", d: "#ff4d2e", soft: "#ffd98a", hi: "#fff4d6", m0: "#ffe9b0", m1: "#ffb000", m2: "#b45309", bl0: "#150a01", bl1: "#0c0600", f0: "#1a0e02", f1: "#050200", glitch: ["#ffb000", "#ff7a00", "#ffd86b"] },
    moon: "radar", horizon: "city", floor: "grid", rain: true, stars: false, aurora: false,
    glyphs: "0123456789ABCDEF<>/\\=+*;:$#%[]{}",
    log: ["ops@mainframe:~$ ./calendar --crt=amber", "[ OK ] phosphor warm-up .............. 60Hz", "[ OK ] reading /dev/notes ............. done", "[ OK ] scheduler: 15s tick ............ armed", "[WARN] 3 reminders pending", "[ .. ] radar sweep: 360 deg ...", "login: operator_"],
    tag: "// CALENDAR.EXE  ·  MAINFRAME  ·  ONLINE", status: "TERMINAL READY ▮",
  },
  {
    id: "aurora", file: "calendar-aurora.svg", label: "Hình nền Aurora cho Lịch", seed: 0xa0a0a123,
    pal: { bg0: "#062a3a", bg1: "#04121f", bg2: "#010409", a: "#5eead4", b: "#818cf8", c: "#a7f3d0", d: "#fb7185", soft: "#c7fff3", hi: "#effffb", m0: "#f0fffc", m1: "#c7fff3", m2: "#5eead4", bl0: "#04121c", bl1: "#020a12", f0: "#06222f", f1: "#010409", glitch: ["#5eead4", "#818cf8", "#a7f3d0"] },
    moon: "moon", horizon: "mountains", floor: "water", rain: false, stars: true, aurora: true,
    glyphs: "",
    log: ["north@pole:~$ ./calendar --sky=aurora", "[ OK ] solar wind ..................... 420 km/s", "[ OK ] magnetosphere .................. stable", "[ OK ] scheduler: 15s tick ............ armed", "[WARN] 3 reminders under the lights", "[ .. ] tracking kp-index ...", "the sky is awake tonight_"],
    tag: "// CALENDAR.EXE  ·  ARCTIC  ·  KP 6", status: "SKY CLEAR ▮",
  },
  {
    id: "crimson", file: "calendar-crimson.svg", label: "Hình nền Crimson cho Lịch", seed: 0xc41150e5,
    pal: { bg0: "#3a0612", bg1: "#190208", bg2: "#060001", a: "#ff2d55", b: "#ff8a00", c: "#ffd166", d: "#ff2d55", soft: "#ffb3c1", hi: "#fff0f3", m0: "#ffd0d8", m1: "#ff2d55", m2: "#7a0019", bl0: "#190208", bl1: "#0d0104", f0: "#1d0309", f1: "#060001", glitch: ["#ff8a00", "#ff2d55", "#ffd166"] },
    moon: "blood", horizon: "city", floor: "grid", rain: true, stars: false, aurora: false,
    glyphs: "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ0123456789<>/\\=+*;:$#%",
    log: ["root@abyss:~# ./calendar --moon=blood", "[ OK ] summoning circle .............. drawn", "[ OK ] binding /notes ................. sealed", "[ OK ] scheduler: 15s tick ............ armed", "[WARN] 3 reminders unrest", "[ .. ] reading the stars ...", "the blood moon rises_"],
    tag: "// CALENDAR.EXE  ·  BLOOD MOON  ·  ONLINE", status: "SEALED ▮",
  },
];

const only = process.argv[2];
const outDir = path.resolve("public/wallpapers");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const r1 = (n) => Math.round(n * 10) / 10;

function build(theme) {
  const { pal } = theme;
  // PRNG có seed (mulberry32)
  let seed = theme.seed;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (a, b) => a + rand() * (b - a);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const glyphs = [...theme.glyphs];
  const glyph = () => glyphs[Math.floor(rand() * glyphs.length)];

  const parts = [];
  const add = (s) => parts.push(s);

  const cutCount = 8;
  const moonCuts =
    theme.moon === "stripe"
      ? Array.from({ length: cutCount }, (_, i) => `<rect x="700" y="${r1(MOON_Y + 30 + i * 20 + i * i * 1.6)}" width="520" height="${r1(3 + i * 1.9)}" fill="#000"/>`)
      : theme.moon === "slit"
        ? Array.from({ length: cutCount }, (_, i) => `<rect x="700" y="${r1(MOON_Y + 6 + i * 24 + i * i * 1.2)}" width="520" height="${r1(2 + i * 1.7)}" fill="#000"/>`)
        : [];

  add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${theme.label}">`);

  // ---------- defs ----------
  add(`<defs>
  <radialGradient id="sky" cx="50%" cy="58%" r="75%"><stop offset="0" stop-color="${pal.bg0}"/><stop offset="0.45" stop-color="${pal.bg1}"/><stop offset="1" stop-color="${pal.bg2}"/></radialGradient>
  <linearGradient id="rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.a}" stop-opacity="0"/><stop offset="0.7" stop-color="${pal.a}" stop-opacity="0.55"/><stop offset="1" stop-color="${pal.soft}" stop-opacity="1"/></linearGradient>
  <linearGradient id="moon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.m0}"/><stop offset="0.35" stop-color="${pal.m1}"/><stop offset="1" stop-color="${pal.m2}"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.f0}" stop-opacity="0.96"/><stop offset="1" stop-color="${pal.f1}" stop-opacity="1"/></linearGradient>
  <linearGradient id="haze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.a}" stop-opacity="0"/><stop offset="1" stop-color="${pal.a}" stop-opacity="0.22"/></linearGradient>
  <linearGradient id="aur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal.a}" stop-opacity="0"/><stop offset="0.35" stop-color="${pal.a}" stop-opacity="0.5"/><stop offset="1" stop-color="${pal.b}" stop-opacity="0"/></linearGradient>
  <radialGradient id="vignette" cx="50%" cy="50%" r="72%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.78"/></radialGradient>
  <radialGradient id="cornerL" cx="6%" cy="0%" r="42%"><stop offset="0" stop-color="${pal.b}" stop-opacity="0.16"/><stop offset="1" stop-color="${pal.b}" stop-opacity="0"/></radialGradient>
  <radialGradient id="cornerR" cx="96%" cy="0%" r="44%"><stop offset="0" stop-color="${pal.a}" stop-opacity="0.14"/><stop offset="1" stop-color="${pal.a}" stop-opacity="0"/></radialGradient>
  <linearGradient id="logBack" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.72"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="hexBack" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.7"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="glowSm" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="blurFar"><feGaussianBlur stdDeviation="1.1"/></filter>
  <filter id="blurAur" filterUnits="userSpaceOnUse" x="-200" y="-200" width="2320" height="1200"><feGaussianBlur stdDeviation="22"/></filter>
  <pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.4" fill="#000" opacity="0.2"/></pattern>
  <mask id="moonMask"><rect width="${W}" height="${H}" fill="#fff"/>${moonCuts.join("")}</mask>
</defs>`);

  // ---------- nền ----------
  add(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  add(`<rect width="${W}" height="${H}" fill="url(#cornerL)"/>`);
  add(`<rect width="${W}" height="${H}" fill="url(#cornerR)"/>`);

  // ---------- sao + cực quang ----------
  if (theme.stars) {
    const stars = [];
    for (let i = 0; i < 260; i++) {
      const y = between(20, HORIZON - 60);
      const near = y / HORIZON;
      stars.push(`<circle cx="${r1(between(0, W))}" cy="${r1(y)}" r="${r1(between(0.5, 1.7))}" fill="${pick([pal.hi, pal.soft, pal.b])}" opacity="${r1(between(0.25, 0.95) * (1.1 - near * 0.5))}"/>`);
    }
    add(`<g>${stars.join("")}</g>`);
  }
  if (theme.aurora) {
    for (let k = 0; k < 4; k++) {
      const base = 150 + k * 62;
      const amp = between(40, 90);
      const phase = between(0, 6.28);
      const freq = between(0.0028, 0.0046);
      // rèm cực quang: các dải đứng, mỗi dải có gradient riêng nên mép trên mờ dần, rồi làm nhòe
      const strips = [];
      for (let x = -40; x <= W + 40; x += 28) {
        const y = base + amp * Math.sin(x * freq + phase) + 24 * Math.sin(x * freq * 2.7 + phase * 1.7);
        const h = 190 + 70 * Math.sin(x * 0.006 + phase * 2) + between(-14, 14);
        strips.push(`<rect x="${x}" y="${r1(y)}" width="34" height="${r1(h)}" fill="url(#aur)"/>`);
      }
      add(`<g opacity="${r1(0.62 - k * 0.08)}" filter="url(#blurAur)">${strips.join("")}</g>`);
    }
  }

  // ---------- mưa ký tự (xa → gần) ----------
  if (theme.rain) {
    const columns = [];
    for (let i = 0; i < 118; i++) {
      const depth = rand();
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
        add(`<text x="${x}" y="${r1(bottom)}" font-family="'MS Gothic','Consolas',monospace" font-size="${size}" fill="${pal.hi}" opacity="${r1(opacity + 0.15)}">${esc(glyph())}</text>`);
      }
    }
  }

  // ---------- mặt trăng / mặt trời ----------
  const CX = 960;
  if (theme.moon === "slit" || theme.moon === "stripe") {
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="250" fill="${pal.m1}" opacity="0.14" filter="url(#glow)"/>`);
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="188" fill="url(#moon)" mask="url(#moonMask)"/>`);
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="206" fill="none" stroke="${pal.a}" stroke-opacity="0.45" stroke-width="1.5"/>`);
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="232" fill="none" stroke="${pal.b}" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="3 9"/>`);
  } else if (theme.moon === "blood") {
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="290" fill="${pal.m1}" opacity="0.16" filter="url(#glow)"/>`);
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="196" fill="url(#moon)"/>`);
    add(`<circle cx="${CX - 60}" cy="${MOON_Y - 40}" r="46" fill="${pal.m2}" opacity="0.35"/><circle cx="${CX + 70}" cy="${MOON_Y + 50}" r="30" fill="${pal.m2}" opacity="0.3"/><circle cx="${CX + 30}" cy="${MOON_Y - 90}" r="22" fill="${pal.m2}" opacity="0.28"/>`);
    for (const [r, o, dash] of [[220, 0.55, ""], [250, 0.3, ' stroke-dasharray="2 8"'], [290, 0.18, ' stroke-dasharray="14 10"']]) {
      add(`<circle cx="${CX}" cy="${MOON_Y}" r="${r}" fill="none" stroke="${pal.a}" stroke-opacity="${o}" stroke-width="1.5"${dash}/>`);
    }
  } else if (theme.moon === "radar") {
    const rings = [];
    for (const r of [70, 140, 210, 280]) rings.push(`<circle cx="${CX}" cy="${MOON_Y}" r="${r}" fill="none" stroke="${pal.a}" stroke-opacity="${r1(0.55 - r / 700)}" stroke-width="1.5"/>`);
    add(`<circle cx="${CX}" cy="${MOON_Y}" r="290" fill="${pal.a}" opacity="0.07" filter="url(#glow)"/>`);
    add(rings.join(""));
    add(`<line x1="${CX - 300}" y1="${MOON_Y}" x2="${CX + 300}" y2="${MOON_Y}" stroke="${pal.a}" stroke-opacity="0.4"/><line x1="${CX}" y1="${MOON_Y - 300}" x2="${CX}" y2="${MOON_Y + 300}" stroke="${pal.a}" stroke-opacity="0.4"/>`);
    add(`<path d="M${CX} ${MOON_Y} L${CX + 280} ${MOON_Y - 80} A290 290 0 0 1 ${CX + 250} ${MOON_Y - 150} Z" fill="${pal.a}" opacity="0.28"/>`);
    for (let i = 0; i < 9; i++) {
      const ang = between(0, 6.28);
      const rad = between(40, 270);
      add(`<circle cx="${r1(CX + Math.cos(ang) * rad)}" cy="${r1(MOON_Y + Math.sin(ang) * rad)}" r="${r1(between(3, 5))}" fill="${pal.hi}" opacity="${r1(between(0.5, 0.95))}"/>`);
    }
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * 6.2832;
      add(`<line x1="${r1(CX + Math.cos(ang) * 290)}" y1="${r1(MOON_Y + Math.sin(ang) * 290)}" x2="${r1(CX + Math.cos(ang) * 304)}" y2="${r1(MOON_Y + Math.sin(ang) * 304)}" stroke="${pal.a}" stroke-opacity="0.6"/>`);
    }
  } else if (theme.moon === "moon") {
    add(`<circle cx="1420" cy="250" r="130" fill="${pal.m2}" opacity="0.18" filter="url(#glow)"/>`);
    add(`<circle cx="1420" cy="250" r="64" fill="url(#moon)"/>`);
    add(`<circle cx="1400" cy="236" r="12" fill="${pal.m2}" opacity="0.3"/><circle cx="1442" cy="268" r="8" fill="${pal.m2}" opacity="0.28"/>`);
  }

  // ---------- chân trời ----------
  function skyline(minH, maxH, fill, windowsOn, edge) {
    let x = -20;
    const g = [];
    while (x < W + 20) {
      const w = Math.floor(between(34, 96));
      const h = Math.floor(between(minH, maxH));
      const y = HORIZON - h;
      g.push(`<rect x="${x}" y="${y}" width="${w}" height="${h + 2}" fill="${fill}"${edge ? ` stroke="${pal.a}" stroke-opacity="0.18"` : ""}/>`);
      if (windowsOn) {
        for (let wy = y + 10; wy < HORIZON - 8; wy += 11) {
          for (let wx = x + 7; wx < x + w - 8; wx += 10) {
            if (rand() < 0.2) g.push(`<rect x="${wx}" y="${wy}" width="4" height="5" fill="${pick([pal.a, pal.b, pal.soft, pal.c])}" opacity="${r1(between(0.45, 0.95))}"/>`);
          }
        }
      }
      if (h > maxH * 0.82 && rand() < 0.7) {
        const ax = x + w / 2;
        g.push(`<line x1="${ax}" y1="${y}" x2="${ax}" y2="${y - 34}" stroke="${pal.a}" stroke-opacity="0.5"/>`);
        g.push(`<circle cx="${ax}" cy="${y - 36}" r="2.4" fill="${pal.d}"/>`);
        g.push(`<circle cx="${ax}" cy="${y - 36}" r="7" fill="${pal.d}" opacity="0.4" filter="url(#glowSm)"/>`);
      }
      x += w + Math.floor(between(0, 6));
    }
    return g.join("");
  }
  function ridge(amp, base, fill, stroke, rough) {
    const pts = [];
    const p1 = between(0, 6.28);
    const p2 = between(0, 6.28);
    for (let x = -20; x <= W + 20; x += 24) {
      const h = base + amp * (0.55 * Math.sin(x * 0.0042 + p1) + 0.3 * Math.sin(x * 0.011 + p2) + 0.15 * Math.sin(x * 0.027)) + between(-rough, rough);
      pts.push(`${x},${r1(HORIZON - Math.max(14, h))}`);
    }
    return `<polygon points="-20,${HORIZON + 2} ${pts.join(" ")} ${W + 20},${HORIZON + 2}" fill="${fill}"${stroke ? ` stroke="${pal.a}" stroke-opacity="0.55" stroke-width="1.6"` : ""}/>`;
  }
  if (theme.horizon === "city") {
    add(`<g opacity="0.85">${skyline(50, 190, pal.bl0, false, false)}</g>`);
    add(`<g>${skyline(80, 330, pal.bl1, true, true)}</g>`);
    add(`<rect x="0" y="${HORIZON - 120}" width="${W}" height="120" fill="url(#haze)"/>`);
  } else {
    add(`<g opacity="0.9">${ridge(210, 190, pal.bl0, false, 8)}</g>`);
    add(`<g>${ridge(150, 110, pal.bl1, true, 6)}</g>`);
    add(`<rect x="0" y="${HORIZON - 120}" width="${W}" height="120" fill="url(#haze)"/>`);
  }

  // ---------- mặt sàn ----------
  add(`<rect x="0" y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="url(#floor)"/>`);
  const FLOOR_H = H - HORIZON;
  if (theme.floor === "grid") {
    const floorLines = [];
    for (let k = -26; k <= 26; k++) {
      floorLines.push(`<line x1="960" y1="${HORIZON}" x2="${960 + k * 150}" y2="${H}" stroke="${pal.b}" stroke-opacity="${r1(0.12 + 0.5 * (1 - Math.abs(k) / 28))}" stroke-width="1.2"/>`);
    }
    const ROWS = 17;
    for (let j = 1; j <= ROWS; j++) {
      const t = j / ROWS;
      const y = r1(HORIZON + FLOOR_H * Math.pow(t, 2.1));
      floorLines.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${pal.a}" stroke-opacity="${r1(0.1 + 0.55 * t)}" stroke-width="${r1(0.8 + t * 1.2)}"/>`);
    }
    add(`<g filter="url(#glow)" opacity="0.8">${floorLines.join("")}</g>`);
    add(`<g>${floorLines.join("")}</g>`);
  } else {
    // mặt nước: cột sáng phản chiếu + gợn ngang
    const ripples = [];
    for (let j = 1; j <= 26; j++) {
      const t = j / 26;
      const y = r1(HORIZON + FLOOR_H * Math.pow(t, 1.7));
      const w = r1(between(160, 700) * (0.5 + t));
      ripples.push(`<line x1="${r1(between(0, W - w))}" y1="${y}" x2="${r1(between(0, W - w) + w)}" y2="${y}" stroke="${pick([pal.a, pal.b, pal.hi])}" stroke-opacity="${r1(0.08 + 0.3 * t)}" stroke-width="${r1(0.8 + t * 1.6)}"/>`);
    }
    add(`<ellipse cx="1420" cy="${HORIZON + 120}" rx="90" ry="300" fill="${pal.m1}" opacity="0.12" filter="url(#glow)"/>`);
    add(`<g>${ripples.join("")}</g>`);
  }
  add(`<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="${pal.a}" stroke-width="2" stroke-opacity="0.9"/>`);
  add(`<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="${pal.a}" stroke-width="8" stroke-opacity="0.3" filter="url(#glowSm)"/>`);

  // ---------- glitch ----------
  for (let i = 0; i < 7; i++) {
    const y = r1(between(60, HORIZON - 40));
    add(`<rect x="${r1(between(0, W - 400))}" y="${y}" width="${r1(between(120, 520))}" height="${r1(between(2, 7))}" fill="${pick(pal.glitch)}" opacity="${r1(between(0.07, 0.16))}"/>`);
  }

  // ---------- HUD ----------
  const MONO = `font-family="'Consolas','Menlo','Courier New',monospace"`;
  const colors = [pal.a, pal.soft, pal.soft, pal.soft, pal.c, pal.b, pal.a];
  add(`<rect x="0" y="52" width="760" height="190" fill="url(#logBack)"/>`);
  add(`<rect x="${W - 360}" y="60" width="360" height="190" fill="url(#hexBack)"/>`);
  add(`<g ${MONO} font-size="15">${theme.log.map((t, i) => `<text x="64" y="${96 + i * 24}" fill="${colors[i]}" opacity="0.8">${esc(t)}</text>`).join("")}</g>`);
  const hex = Array.from({ length: 9 }, (_, r) => `${(0x4a00 + r * 16).toString(16).toUpperCase().padStart(4, "0")}  ${Array.from({ length: 8 }, () => Math.floor(rand() * 256).toString(16).toUpperCase().padStart(2, "0")).join(" ")}`);
  add(`<g ${MONO} font-size="13" text-anchor="end">${hex.map((t, i) => `<text x="${W - 64}" y="${96 + i * 20}" fill="${pal.a}" opacity="${r1(0.62 - i * 0.045)}">${t}</text>`).join("")}</g>`);
  const b = 48;
  const L = 70;
  const corner = (x, y, dx, dy) => `<path d="M${x} ${y + dy * L} V${y} H${x + dx * L}" fill="none" stroke="${pal.a}" stroke-width="2.5" stroke-opacity="0.85"/>`;
  add(`<g>${corner(b, b, 1, 1)}${corner(W - b, b, -1, 1)}${corner(b, H - b, 1, -1)}${corner(W - b, H - b, -1, -1)}</g>`);
  const ticks = [];
  for (let i = 0; i < 40; i++) {
    const y = 170 + i * 21;
    const long = i % 5 === 0;
    ticks.push(`<line x1="${b}" y1="${y}" x2="${b + (long ? 16 : 8)}" y2="${y}" stroke="${pal.a}" stroke-opacity="0.45"/>`);
    ticks.push(`<line x1="${W - b}" y1="${y}" x2="${W - b - (long ? 16 : 8)}" y2="${y}" stroke="${pal.a}" stroke-opacity="0.45"/>`);
  }
  add(`<g>${ticks.join("")}</g>`);
  add(`<text x="${b + 18}" y="${H - b - 20}" ${MONO} font-size="34" font-weight="700" fill="${pal.a}" letter-spacing="6" filter="url(#glowSm)" opacity="0.9">IT_TOOL_HUB</text>`);
  add(`<text x="${b + 18}" y="${H - b - 20}" ${MONO} font-size="34" font-weight="700" fill="${pal.hi}" letter-spacing="6">IT_TOOL_HUB</text>`);
  add(`<text x="${b + 18}" y="${H - b + 2}" ${MONO} font-size="14" fill="${pal.b}" letter-spacing="4" opacity="0.85">${esc(theme.tag)}</text>`);
  add(`<text x="${W - b - 18}" y="${H - b - 6}" ${MONO} font-size="16" fill="${pal.a}" text-anchor="end" letter-spacing="3" opacity="0.85">${esc(theme.status)}</text>`);

  // ---------- scanline + vignette ----------
  add(`<rect width="${W}" height="${H}" fill="url(#scan)"/>`);
  add(`<rect width="${W}" height="${H}" fill="url(#vignette)"/>`);
  add(`</svg>`);
  return parts.join("\n");
}

mkdirSync(outDir, { recursive: true });
for (const theme of [...THEMES, ...SCENE_THEMES]) {
  if (only && only !== theme.id) continue;
  const svg = theme.scene ? buildScene(theme) : build(theme);
  const file = path.join(outDir, theme.file);
  writeFileSync(file, svg);
  console.log(`${theme.id.padEnd(10)} → ${file} (${Math.round(svg.length / 1024)} KB)`);
}
