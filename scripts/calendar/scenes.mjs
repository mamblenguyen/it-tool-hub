// Các cảnh ảnh nền ngoài chủ đề Hacker: Vũ trụ, Thiên nhiên, Tối giản. Dùng bởi make-wallpaper.mjs.
// Không có HUD/terminal: chỉ là tranh, để làm hình nền màn hình cũng đẹp.
const W = 1920;
const H = 1080;
const r1 = (n) => Math.round(n * 10) / 10;

export const SCENE_THEMES = [
  // ---------------- Vũ trụ ----------------
  {
    id: "nebula", file: "calendar-nebula.svg", scene: "space", label: "Hình nền Tinh vân", seed: 0x0e00a001,
    sky: ["#1a0a2e", "#0b0616", "#030108"], neb: [["#f472b6", 1500, 380, 0.0034], ["#8b5cf6", 520, 700, 0.0029], ["#22d3ee", 1000, 120, 0.0042]],
    focus: "planetCorner", planet: ["#f5d0fe", "#c084fc", "#3b0764"], star: "#fdf4ff",
  },
  {
    id: "galaxy", file: "calendar-galaxy.svg", scene: "space", label: "Hình nền Thiên hà", seed: 0x0e00a002,
    sky: ["#0a1535", "#050a1c", "#010208"], neb: [["#3b82f6", 960, 540, 0.0026], ["#6366f1", 1500, 220, 0.0035], ["#22d3ee", 320, 800, 0.004]],
    focus: "ringed", planet: ["#bfdbfe", "#60a5fa", "#1e3a8a"], ring: "#bae6fd", star: "#eff6ff",
  },
  {
    id: "eclipse", file: "calendar-eclipse.svg", scene: "space", label: "Hình nền Nhật thực", seed: 0x0e00a003,
    sky: ["#1c0f05", "#0a0502", "#020101"], neb: [["#f97316", 960, 470, 0.0045], ["#7c2d12", 300, 900, 0.003]],
    focus: "eclipse", planet: ["#fff7ed", "#fb923c", "#7c2d12"], star: "#fff7ed",
  },
  {
    id: "mars", file: "calendar-mars.svg", scene: "space", label: "Hình nền Sao Hoả", seed: 0x0e00a004,
    sky: ["#2a0e08", "#10050a", "#030102"], neb: [["#ef4444", 400, 220, 0.0036], ["#a855f7", 1500, 300, 0.003]],
    focus: "planetLow", planet: ["#fdba74", "#ea580c", "#7c2d12"], star: "#fff1e6",
  },
  // ---------------- Thiên nhiên ----------------
  {
    id: "forest", file: "calendar-forest.svg", scene: "nature", label: "Hình nền Rừng sương", seed: 0x0e00b001,
    sky: ["#1e3a2a", "#4d7a52", "#d9e8b0"], sun: { x: 1350, y: 430, r: 70, c: "#fff6c4", glow: "#fdf0a0" },
    layers: [{ y: 560, amp: 150, c: "#6f9a74" }, { y: 640, amp: 130, c: "#4f8058" }, { y: 720, amp: 110, c: "#356a45" }, { y: 810, amp: 90, c: "#1f4a30" }], mist: "#e6f1c8", pines: "#0b2a18", particles: null, stars: false,
  },
  {
    id: "sunset", file: "calendar-sunset.svg", scene: "nature", label: "Hình nền Hoàng hôn biển", seed: 0x0e00b002,
    sky: ["#2b1055", "#d9437a", "#ffb36b"], sun: { x: 960, y: 600, r: 120, c: "#fff1c9", glow: "#ffa45c" }, horizon: 640,
    layers: [{ y: 646, amp: 40, c: "#5b2a6e", x0: 1180, x1: 1940, bottom: 650 }], water: ["#e0517d", "#3a1450"], mist: "#ff9d6b", particles: null, stars: true,
  },
  {
    id: "snow", file: "calendar-snow.svg", scene: "nature", label: "Hình nền Núi tuyết", seed: 0x0e00b003,
    sky: ["#0b1f3a", "#3b6a99", "#cfe6f7"], sun: { x: 520, y: 360, r: 46, c: "#ffffff", glow: "#dbeafe" },
    layers: [{ y: 600, amp: 260, c: "#7f9fc2", cap: true }, { y: 700, amp: 200, c: "#4d6f98", cap: true }, { y: 790, amp: 130, c: "#2b4668" }, { y: 880, amp: 80, c: "#16273f" }], mist: "#dbeafe", pines: "#0a1626", particles: "snow", stars: true,
  },
  {
    id: "sakura", file: "calendar-sakura.svg", scene: "nature", label: "Hình nền Hoa anh đào", seed: 0x0e00b004,
    sky: ["#3b1b4a", "#d86a9a", "#ffd9c4"], sun: { x: 560, y: 380, r: 130, c: "#fff3ec", glow: "#ffc2d6" },
    layers: [{ y: 640, amp: 190, c: "#9a5a8e", fuji: true }, { y: 740, amp: 90, c: "#6b3a75" }, { y: 840, amp: 60, c: "#3f2150" }], mist: "#ffd0dc", particles: "petals", branch: true, stars: false,
  },
  // ---------------- Tối giản ----------------
  {
    id: "graphite", file: "calendar-graphite.svg", scene: "minimal", label: "Hình nền Than chì", seed: 0x0e00c001,
    kind: "blobs", bg: ["#0c0d10", "#181a20"], blobs: [{ x: 1500, y: 260, r: 420, c: "#3b82f6", o: 0.28 }, { x: 300, y: 860, r: 460, c: "#8b5cf6", o: 0.2 }, { x: 1100, y: 980, r: 300, c: "#06b6d4", o: 0.12 }], dots: "#ffffff", dotOpacity: 0.07,
  },
  {
    id: "paper", file: "calendar-paper.svg", scene: "minimal", label: "Hình nền Giấy", seed: 0x0e00c002,
    kind: "blobs", bg: ["#fbf8f1", "#efe8da"], blobs: [{ x: 1550, y: 220, r: 420, c: "#fdba74", o: 0.35 }, { x: 260, y: 840, r: 440, c: "#5eead4", o: 0.3 }, { x: 1000, y: 1000, r: 320, c: "#c4b5fd", o: 0.25 }], dots: "#7c6f5a", dotOpacity: 0.16,
  },
  {
    id: "ocean", file: "calendar-ocean.svg", scene: "minimal", label: "Hình nền Sóng biển", seed: 0x0e00c003,
    kind: "waves", bg: ["#04101f", "#0b3b5e"], waves: ["#38bdf8", "#2dd4bf", "#60a5fa", "#22d3ee", "#818cf8"],
  },
  {
    id: "pastel", file: "calendar-pastel.svg", scene: "minimal", label: "Hình nền Pastel", seed: 0x0e00c004,
    kind: "blobs", bg: ["#fdf7ff", "#f4ecff"], blobs: [{ x: 360, y: 260, r: 480, c: "#c4b5fd", o: 0.6 }, { x: 1500, y: 300, r: 460, c: "#fbcfe8", o: 0.7 }, { x: 1100, y: 900, r: 520, c: "#fed7aa", o: 0.6 }, { x: 260, y: 960, r: 380, c: "#bbf7d0", o: 0.55 }], dots: "#7c5cff", dotOpacity: 0.1,
  },
];

function makeRand(seedValue) {
  let seed = seedValue;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { rand, between: (a, b) => a + rand() * (b - a), pick: (list) => list[Math.floor(rand() * list.length)] };
}

const hexRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const open = (label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">`;

/** Dải núi/đồi: đường gấp khúc mượt theo tổng vài sóng sin; x0..x1 giới hạn bề ngang (đảo nhỏ ngoài biển) */
function ridge(rg, { y, amp, c, cap, fuji, x0 = -20, x1 = W + 20, bottom = H }, id) {
  const p1 = rg.between(0, 6.28);
  const p2 = rg.between(0, 6.28);
  const pts = [];
  for (let x = x0; x <= x1; x += 20) {
    const wave = 0.5 * Math.sin(x * 0.0036 + p1) + 0.3 * Math.sin(x * 0.0095 + p2) + 0.2 * Math.sin(x * 0.024 + p1 * 2);
    let h = amp * (0.55 + 0.5 * wave);
    if (cap) h += amp * 0.3 * Math.abs(Math.sin(x * 0.0058 + p2)); // đỉnh nhọn
    if (fuji) h = amp * (1.25 - Math.min(1.1, Math.abs(x - 1380) / 520)) + amp * 0.1 * wave; // một ngọn núi lớn
    pts.push(`${x},${r1(y - Math.max(8, h))}`);
  }
  const fill = cap ? `url(#cap${id})` : c;
  const grad = cap
    ? `<linearGradient id="cap${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f9ff"/><stop offset="0.22" stop-color="#d7e8f7"/><stop offset="0.45" stop-color="${c}"/><stop offset="1" stop-color="${c}"/></linearGradient>`
    : "";
  return { grad, shape: `<polygon points="${x0},${bottom} ${pts.join(" ")} ${x1},${bottom}" fill="${fill}"/>` };
}

function space(t) {
  const rg = makeRand(t.seed);
  const out = [open(t.label)];
  const defs = [
    `<radialGradient id="sky" cx="50%" cy="55%" r="80%"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset="0.5" stop-color="${t.sky[1]}"/><stop offset="1" stop-color="${t.sky[2]}"/></radialGradient>`,
    `<radialGradient id="vignette" cx="50%" cy="50%" r="75%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.65"/></radialGradient>`,
    `<filter id="blur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>`,
    `<filter id="blur18" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="18"/></filter>`,
  ];
  const nebula = [];
  t.neb.forEach(([color, cx, cy, freq], i) => {
    const [r, g, b] = hexRgb(color);
    defs.push(
      `<filter id="nb${i}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${r1(freq * 1000) / 1000}" numOctaves="5" seed="${(t.seed + i * 7) % 90}"/><feColorMatrix type="matrix" values="0 0 0 0 ${r1(r)} 0 0 0 0 ${r1(g)} 0 0 0 0 ${r1(b)} 0 0 0 2.6 -0.98"/></filter>`,
      `<radialGradient id="mg${i}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${i === 0 ? 760 : 560}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>`,
      `<mask id="mk${i}"><rect width="${W}" height="${H}" fill="url(#mg${i})"/></mask>`,
    );
    nebula.push(`<rect width="${W}" height="${H}" filter="url(#nb${i})" mask="url(#mk${i})" opacity="${i === 0 ? 0.95 : 0.75}"/>`);
  });

  const stars = [];
  for (let i = 0; i < 460; i++) {
    stars.push(`<circle cx="${r1(rg.between(0, W))}" cy="${r1(rg.between(0, H))}" r="${r1(rg.between(0.35, 1.25))}" fill="${t.star}" opacity="${r1(rg.between(0.18, 0.9))}"/>`);
  }
  const bright = [];
  for (let i = 0; i < 34; i++) {
    const x = r1(rg.between(40, W - 40));
    const y = r1(rg.between(40, H - 40));
    const s = rg.between(1.4, 2.6);
    bright.push(`<circle cx="${x}" cy="${y}" r="${r1(s * 4)}" fill="${t.star}" opacity="0.28" filter="url(#blur6)"/><circle cx="${x}" cy="${y}" r="${r1(s)}" fill="#fff"/>`);
    if (i % 3 === 0) bright.push(`<path d="M${x - s * 7} ${y}H${x + s * 7}M${x} ${y - s * 7}V${y + s * 7}" stroke="${t.star}" stroke-width="0.8" opacity="0.6"/>`);
  }

  const [p0, p1, p2] = t.planet ?? [];
  const planetGrad = (id, cx, cy, r) =>
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx - r * 0.38}" cy="${cy - r * 0.4}" r="${r * 1.55}"><stop offset="0" stop-color="${p0}"/><stop offset="0.38" stop-color="${p1}"/><stop offset="1" stop-color="${p2}"/></radialGradient>`;
  const body = [];
  if (t.focus === "ringed") {
    const cx = 1430;
    const cy = 640;
    const r = 205;
    defs.push(planetGrad("pl", cx, cy, r), `<clipPath id="plc"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`);
    const ring = (w, o) => `<ellipse cx="${cx}" cy="${cy}" rx="${r * 2.1}" ry="${r * 0.46}" fill="none" stroke="${t.ring}" stroke-width="${w}" opacity="${o}"/>`;
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r * 1.35}" fill="${p1}" opacity="0.18" filter="url(#blur18)"/>`);
    body.push(`<g transform="rotate(-17 ${cx} ${cy})">${ring(30, 0.28)}${ring(10, 0.5)}${ring(2, 0.9)}</g>`);
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#pl)"/>`);
    // dải mây trên hành tinh
    body.push(`<g clip-path="url(#plc)" opacity="0.22">${[-0.6, -0.25, 0.1, 0.42, 0.7].map((k) => `<ellipse cx="${cx}" cy="${r1(cy + r * k)}" rx="${r}" ry="${r1(r * 0.07)}" fill="${p2}"/>`).join("")}<circle cx="${cx + r * 0.55}" cy="${cy + r * 0.45}" r="${r * 1.1}" fill="#000" opacity="0.5"/></g>`);
    body.push(`<g transform="rotate(-17 ${cx} ${cy})"><path d="M${cx - r * 2.1} ${cy} A${r * 2.1} ${r * 0.46} 0 0 0 ${cx + r * 2.1} ${cy}" fill="none" stroke="${t.ring}" stroke-width="10" opacity="0.5"/><path d="M${cx - r * 2.1} ${cy} A${r * 2.1} ${r * 0.46} 0 0 0 ${cx + r * 2.1} ${cy}" fill="none" stroke="${t.ring}" stroke-width="2" opacity="0.9"/></g>`);
  } else if (t.focus === "eclipse") {
    const cx = 960;
    const cy = 470;
    const r = 168;
    defs.push(`<radialGradient id="cor" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r * 2.6}"><stop offset="0.38" stop-color="${p0}" stop-opacity="0.95"/><stop offset="0.42" stop-color="${p1}" stop-opacity="0.7"/><stop offset="0.6" stop-color="${p1}" stop-opacity="0.22"/><stop offset="1" stop-color="${p2}" stop-opacity="0"/></radialGradient>`);
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r * 2.6}" fill="url(#cor)"/>`);
    for (let i = 0; i < 28; i++) {
      const a = rg.between(0, 6.2832);
      const len = rg.between(r * 0.6, r * 1.9);
      body.push(`<line x1="${r1(cx + Math.cos(a) * r)}" y1="${r1(cy + Math.sin(a) * r)}" x2="${r1(cx + Math.cos(a) * (r + len))}" y2="${r1(cy + Math.sin(a) * (r + len))}" stroke="${p1}" stroke-width="${r1(rg.between(1, 3))}" opacity="${r1(rg.between(0.08, 0.3))}" filter="url(#blur6)"/>`);
    }
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r + 2}" fill="#000" stroke="${p0}" stroke-width="2.5" stroke-opacity="0.9"/>`);
    body.push(`<circle cx="${cx + r * 0.72}" cy="${cy - r * 0.7}" r="26" fill="#fff" opacity="0.9" filter="url(#blur6)"/><circle cx="${cx + r * 0.72}" cy="${cy - r * 0.7}" r="5" fill="#fff"/>`);
  } else if (t.focus === "planetLow") {
    const R = 1700;
    const cx = 960;
    const cy = H + R - 250;
    defs.push(
      `<radialGradient id="mp" gradientUnits="userSpaceOnUse" cx="${cx + 300}" cy="${cy - R}" r="${R * 0.9}"><stop offset="0" stop-color="${p0}"/><stop offset="0.25" stop-color="${p1}"/><stop offset="0.75" stop-color="${p2}"/><stop offset="1" stop-color="#1a0503"/></radialGradient>`,
      `<clipPath id="mpc"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>`,
    );
    body.push(`<circle cx="${cx}" cy="${cy}" r="${R + 26}" fill="none" stroke="${p0}" stroke-width="34" opacity="0.22" filter="url(#blur18)"/>`);
    body.push(`<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#mp)"/>`);
    const crat = [];
    for (let i = 0; i < 34; i++) {
      const x = rg.between(0, W);
      const y = H - rg.between(10, 240);
      const rr = rg.between(14, 90);
      crat.push(`<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rr)}" ry="${r1(rr * 0.22)}" fill="#3b0a05" opacity="${r1(rg.between(0.15, 0.4))}"/>`);
    }
    body.push(`<g clip-path="url(#mpc)">${crat.join("")}</g>`);
    body.push(`<circle cx="1480" cy="250" r="34" fill="#cbb7a6"/><circle cx="1470" cy="242" r="34" fill="#000" opacity="0.25"/><circle cx="1480" cy="250" r="64" fill="${p0}" opacity="0.12" filter="url(#blur18)"/>`);
  } else {
    // planetCorner
    const cx = 240;
    const cy = 860;
    const r = 300;
    defs.push(planetGrad("pc", cx, cy, r));
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r * 1.25}" fill="${p1}" opacity="0.22" filter="url(#blur18)"/>`);
    body.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#pc)"/>`);
    body.push(`<circle cx="1560" cy="230" r="46" fill="${p0}" opacity="0.95"/><circle cx="1576" cy="218" r="44" fill="#0b0616"/>`);
  }

  out.push(`<defs>${defs.join("")}</defs>`);
  out.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  out.push(nebula.join(""));
  out.push(`<g>${stars.join("")}</g><g>${bright.join("")}</g>`);
  out.push(body.join(""));
  out.push(`<rect width="${W}" height="${H}" fill="url(#vignette)"/></svg>`);
  return out.join("\n");
}

function nature(t) {
  const rg = makeRand(t.seed);
  const out = [open(t.label)];
  const hy = t.horizon ?? 640;
  const defs = [
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset="0.55" stop-color="${t.sky[1]}"/><stop offset="1" stop-color="${t.sky[2]}"/></linearGradient>`,
    `<radialGradient id="vignette" cx="50%" cy="50%" r="78%"><stop offset="0.62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.5"/></radialGradient>`,
    `<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.mist}" stop-opacity="0"/><stop offset="1" stop-color="${t.mist}" stop-opacity="0.5"/></linearGradient>`,
    `<radialGradient id="sunGlow"><stop offset="0" stop-color="${t.sun.glow}" stop-opacity="0.85"/><stop offset="1" stop-color="${t.sun.glow}" stop-opacity="0"/></radialGradient>`,
    `<filter id="blur4"><feGaussianBlur stdDeviation="4"/></filter>`,
    `<filter id="blur2"><feGaussianBlur stdDeviation="1.6"/></filter>`,
  ];
  const body = [];
  body.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  if (t.stars) {
    for (let i = 0; i < 160; i++) {
      const y = rg.between(10, hy - 160);
      body.push(`<circle cx="${r1(rg.between(0, W))}" cy="${r1(y)}" r="${r1(rg.between(0.4, 1.4))}" fill="#fff" opacity="${r1(rg.between(0.2, 0.8) * (1 - y / hy))}"/>`);
    }
  }
  body.push(`<circle cx="${t.sun.x}" cy="${t.sun.y}" r="${t.sun.r * 5}" fill="url(#sunGlow)"/>`);
  body.push(`<circle cx="${t.sun.x}" cy="${t.sun.y}" r="${t.sun.r}" fill="${t.sun.c}"/>`);

  if (t.water) {
    // mặt biển + vệt nắng + sóng lăn tăn
    defs.push(`<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.water[0]}"/><stop offset="1" stop-color="${t.water[1]}"/></linearGradient>`);
    body.push(`<rect y="${hy}" width="${W}" height="${H - hy}" fill="url(#sea)"/>`);
    for (let j = 0; j < 46; j++) {
      const k = j / 46;
      const y = hy + 6 + (H - hy - 10) * Math.pow(k, 1.5);
      const w = (60 + 520 * k) * rg.between(0.5, 1);
      body.push(`<rect x="${r1(t.sun.x - w / 2 + rg.between(-30, 30) * (1 + k * 3))}" y="${r1(y)}" width="${r1(w)}" height="${r1(1.4 + k * 3)}" rx="2" fill="${t.sun.c}" opacity="${r1(0.75 - k * 0.5)}"/>`);
    }
    for (let j = 0; j < 70; j++) {
      const k = rg.between(0, 1);
      const y = hy + 10 + (H - hy - 20) * k;
      body.push(`<rect x="${r1(rg.between(0, W))}" y="${r1(y)}" width="${r1(rg.between(40, 220) * (0.4 + k))}" height="1.4" fill="#fff" opacity="${r1(rg.between(0.04, 0.16))}"/>`);
    }
  }

  t.layers.forEach((layer, i) => {
    const { grad, shape } = ridge(rg, layer, i);
    if (grad) defs.push(grad);
    body.push(shape);
    if (!t.water) body.push(`<rect y="${layer.y - layer.amp}" width="${W}" height="${layer.amp + 170}" fill="url(#mist)" opacity="${r1(0.5 + i * 0.05)}"/>`);
  });
  if (t.water) body.push(`<rect y="${hy - 60}" width="${W}" height="80" fill="url(#mist)" opacity="0.5"/>`);

  if (t.pines) {
    const trees = [];
    for (let x = -30; x < W + 40; x += rg.between(34, 70)) {
      const h = rg.between(110, 280) * (x > 400 && x < 1500 ? 0.55 : 1);
      const w = h * 0.34;
      const base = H + 10;
      for (let tier = 0; tier < 4; tier++) {
        const ty = base - h * (0.18 + tier * 0.22);
        const tw = w * (1 - tier * 0.2);
        trees.push(`<polygon points="${r1(x - tw)},${r1(ty)} ${r1(x)},${r1(ty - h * 0.34)} ${r1(x + tw)},${r1(ty)}" fill="${t.pines}"/>`);
      }
      trees.push(`<rect x="${r1(x - 3)}" y="${r1(base - h * 0.2)}" width="6" height="${r1(h * 0.2)}" fill="${t.pines}"/>`);
    }
    body.push(`<g>${trees.join("")}</g>`);
  }

  if (t.branch) {
    // cành anh đào từ góc trên bên phải
    const strokes = [
      ["M1960 40 C1700 90 1560 200 1330 190 C1180 184 1090 120 940 150", 18],
      ["M1620 130 C1560 230 1500 300 1380 340", 9],
      ["M1280 190 C1240 120 1200 80 1120 60", 7],
      ["M1480 150 C1470 90 1500 40 1560 0", 8],
    ];
    for (const [d, w] of strokes) body.push(`<path d="${d}" fill="none" stroke="#2a1226" stroke-width="${w}" stroke-linecap="round"/>`);
    const spots = [[1620, 140], [1500, 190], [1380, 190], [1250, 170], [1120, 150], [1000, 150], [1450, 290], [1380, 330], [1210, 90], [1130, 70], [1540, 40], [1790, 90]];
    const bloom = [];
    for (const [sx, sy] of spots) {
      for (let k = 0; k < 16; k++) {
        const x = sx + rg.between(-70, 70);
        const y = sy + rg.between(-50, 50);
        const r = rg.between(7, 15);
        bloom.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${rg.pick(["#ffd1e1", "#ffb3cf", "#ff9bbd", "#fff0f5"])}" opacity="${r1(rg.between(0.7, 1))}"/>`);
        if (k % 3 === 0) bloom.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r * 0.35)}" fill="#e11d74" opacity="0.6"/>`);
      }
    }
    body.push(`<g>${bloom.join("")}</g>`);
  }

  if (t.particles === "snow") {
    for (let i = 0; i < 220; i++) {
      const near = rg.between(0, 1);
      body.push(`<circle cx="${r1(rg.between(0, W))}" cy="${r1(rg.between(0, H))}" r="${r1(1 + near * 3)}" fill="#fff" opacity="${r1(0.25 + near * 0.6)}"${near > 0.75 ? ' filter="url(#blur2)"' : ""}/>`);
    }
  } else if (t.particles === "petals") {
    for (let i = 0; i < 90; i++) {
      const x = rg.between(0, W);
      const y = rg.between(60, H);
      body.push(`<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(rg.between(4, 9))}" ry="${r1(rg.between(2.4, 5))}" transform="rotate(${r1(rg.between(0, 180))} ${r1(x)} ${r1(y)})" fill="${rg.pick(["#ffd1e1", "#ffb3cf", "#fff0f5"])}" opacity="${r1(rg.between(0.45, 0.95))}"/>`);
    }
  }

  out.push(`<defs>${defs.join("")}</defs>`, body.join(""), `<rect width="${W}" height="${H}" fill="url(#vignette)"/></svg>`);
  return out.join("\n");
}

function minimal(t) {
  const rg = makeRand(t.seed);
  const out = [open(t.label)];
  const defs = [
    `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset="1" stop-color="${t.bg[1]}"/></linearGradient>`,
    `<filter id="soft" filterUnits="userSpaceOnUse" x="-400" y="-400" width="2720" height="1880"><feGaussianBlur stdDeviation="90"/></filter>`,
  ];
  const body = [`<rect width="${W}" height="${H}" fill="url(#bg)"/>`];
  if (t.kind === "waves") {
    defs.push(`<linearGradient id="wv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
    t.waves.forEach((c, i) => {
      const base = 420 + i * 120;
      const amp = 60 + i * 12;
      const f = 0.0026 + i * 0.0004;
      const ph = rg.between(0, 6.28);
      const pts = [];
      for (let x = -20; x <= W + 20; x += 20) pts.push(`${x},${r1(base + amp * Math.sin(x * f + ph) + amp * 0.4 * Math.sin(x * f * 2.3 + ph * 1.6))}`);
      body.push(`<polygon points="-20,${H} ${pts.join(" ")} ${W + 20},${H}" fill="${c}" opacity="${r1(0.16 + i * 0.07)}"/>`);
      body.push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${c}" stroke-width="1.6" opacity="${r1(0.5 + i * 0.06)}"/>`);
    });
    body.push(`<rect width="${W}" height="${H}" fill="url(#wv)" opacity="0.18"/>`);
  } else {
    body.push(`<g filter="url(#soft)">${t.blobs.map((b) => `<circle cx="${b.x}" cy="${b.y}" r="${b.r}" fill="${b.c}" opacity="${b.o}"/>`).join("")}</g>`);
    defs.push(`<pattern id="dots" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="${t.dots}" opacity="${t.dotOpacity}"/></pattern>`);
    body.push(`<rect width="${W}" height="${H}" fill="url(#dots)"/>`);
  }
  out.push(`<defs>${defs.join("")}</defs>`, body.join(""), `</svg>`);
  return out.join("\n");
}

export function buildScene(theme) {
  if (theme.scene === "space") return space(theme);
  if (theme.scene === "nature") return nature(theme);
  return minimal(theme);
}
