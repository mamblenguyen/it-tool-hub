// Hình ảnh nguyên bản của 365 Word Quest, vẽ bằng SVG (không dùng emoji / tài nguyên của trò chơi khác).
// Inline nên không phải tải thêm file; mỗi đối thủ một thiết kế riêng.
import type { EnemyRank, GemId, NodeKind, PotionId } from "../types";
import { GEMS } from "../data/gems";

type SvgProps = { className?: string; title?: string };

export function HeroArt({ className, title = "Nhân vật" }: SvgProps) {
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={title}>
      <ellipse cx="60" cy="112" rx="30" ry="5" fill="#000" opacity=".2" />
      {/* áo choàng */}
      <path d="M32 108 L40 62 Q60 50 80 62 L88 108 Z" fill="#3b2a6b" />
      <path d="M44 108 L50 66 Q60 60 70 66 L76 108 Z" fill="#5a43a3" />
      <path d="M58 64 L62 64 L64 108 L56 108 Z" fill="#f6d365" opacity=".7" />
      {/* đầu + mũ trùm */}
      <circle cx="60" cy="44" r="15" fill="#f2c9a0" />
      <path d="M40 48 Q42 18 60 16 Q78 18 80 48 Q72 34 60 33 Q48 34 40 48 Z" fill="#3b2a6b" />
      <circle cx="54" cy="45" r="2.2" fill="#2b1d16" />
      <circle cx="66" cy="45" r="2.2" fill="#2b1d16" />
      <path d="M55 52 Q60 56 65 52" stroke="#2b1d16" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <ellipse cx="50" cy="50" rx="3" ry="1.6" fill="#f29b9b" opacity=".6" />
      <ellipse cx="70" cy="50" rx="3" ry="1.6" fill="#f29b9b" opacity=".6" />
      {/* sách phép */}
      <g transform="rotate(-12 32 78)">
        <rect x="18" y="68" width="28" height="22" rx="2" fill="#8b2f2f" />
        <rect x="21" y="70" width="22" height="18" rx="1" fill="#f7ecd2" />
        <path d="M32 70 V88" stroke="#c9b48a" strokeWidth="1.2" />
        <path d="M24 75 H30 M24 79 H30 M34 75 H40 M34 79 H40" stroke="#a08b62" strokeWidth="1" />
      </g>
      {/* bút lông phát sáng */}
      <g transform="rotate(28 90 70)">
        <path d="M88 52 Q98 60 90 84 L87 84 Q90 64 84 54 Z" fill="#fff3c4" />
        <path d="M87 84 L89 92" stroke="#c99a2e" strokeWidth="2" strokeLinecap="round" />
      </g>
      <circle cx="96" cy="50" r="4" fill="#ffe680" opacity=".8" />
    </svg>
  );
}

const ENEMY_ART: Record<string, (p: { rank: EnemyRank }) => React.ReactNode> = {
  slime: () => (
    <>
      <path d="M18 100 Q14 58 60 42 Q106 58 102 100 Q60 108 18 100 Z" fill="#52c27a" />
      <path d="M30 92 Q30 64 60 54 Q80 60 86 72" stroke="#9ff0bd" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
      <circle cx="46" cy="76" r="8" fill="#fff" /><circle cx="74" cy="76" r="8" fill="#fff" />
      <circle cx="47" cy="78" r="4" fill="#1b3a26" /><circle cx="75" cy="78" r="4" fill="#1b3a26" />
      <path d="M50 92 Q60 98 70 92" stroke="#1b3a26" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </>
  ),
  goblin: () => (
    <>
      <path d="M20 52 L42 62 L40 72 Z" fill="#6fa23a" /><path d="M100 52 L78 62 L80 72 Z" fill="#6fa23a" />
      <ellipse cx="60" cy="72" rx="26" ry="28" fill="#86bf47" />
      <path d="M36 98 L60 110 L84 98 L80 112 L40 112 Z" fill="#7a4b2a" />
      <path d="M44 66 L54 70" stroke="#2c1b0e" strokeWidth="3" strokeLinecap="round" /><path d="M76 66 L66 70" stroke="#2c1b0e" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="74" r="4" fill="#ffe14d" /><circle cx="70" cy="74" r="4" fill="#ffe14d" />
      <path d="M48 88 Q60 82 72 88 L68 92 L64 88 L60 92 L56 88 L52 92 Z" fill="#fff" stroke="#2c1b0e" strokeWidth="1.5" />
      <path d="M38 44 Q60 30 82 44 L76 50 Q60 42 44 50 Z" fill="#a33b2b" />
    </>
  ),
  golem: () => (
    <>
      <rect x="30" y="36" width="60" height="44" rx="6" fill="#8a8f98" />
      <rect x="20" y="76" width="80" height="34" rx="6" fill="#6f747d" />
      <rect x="10" y="62" width="18" height="40" rx="5" fill="#7c818a" /><rect x="92" y="62" width="18" height="40" rx="5" fill="#7c818a" />
      <path d="M40 44 L52 52 M68 52 L80 44 M44 92 L56 98 M70 88 L64 104" stroke="#555a62" strokeWidth="2" />
      <rect x="42" y="54" width="12" height="8" rx="2" fill="#5ad1ff" /><rect x="66" y="54" width="12" height="8" rx="2" fill="#5ad1ff" />
      <path d="M50 70 H70" stroke="#3a3e45" strokeWidth="3" strokeLinecap="round" />
      <path d="M56 30 L64 30 L60 22 Z" fill="#5ad1ff" />
    </>
  ),
  witch: () => (
    <>
      <path d="M34 110 Q40 70 60 62 Q80 70 86 110 Z" fill="#3d1f4f" />
      <circle cx="60" cy="56" r="14" fill="#b9d7a8" />
      <path d="M30 46 L90 46 L74 40 L62 6 L50 40 Z" fill="#2a1438" />
      <rect x="44" y="40" width="32" height="5" fill="#9b5de5" />
      <circle cx="54" cy="56" r="3" fill="#9b5de5" /><circle cx="66" cy="56" r="3" fill="#9b5de5" />
      <path d="M54 64 Q60 60 66 64" stroke="#2a1438" strokeWidth="2" fill="none" />
      <path d="M86 70 L104 52" stroke="#5c3a21" strokeWidth="3" strokeLinecap="round" />
      <circle cx="105" cy="50" r="6" fill="#d36bff" opacity=".9" />
    </>
  ),
  icebeast: () => (
    <>
      <ellipse cx="60" cy="80" rx="40" ry="30" fill="#dceefc" />
      <path d="M22 70 L30 50 L38 66 L46 46 L54 64 L62 44 L70 64 L78 46 L86 66 L94 52 L98 72" fill="#b6dcf7" />
      <circle cx="46" cy="76" r="6" fill="#1c71d8" /><circle cx="74" cy="76" r="6" fill="#1c71d8" />
      <path d="M44 92 L50 100 L56 92 L62 100 L68 92 L74 100" stroke="#5aa9e6" strokeWidth="3" fill="none" strokeLinejoin="round" />
      <path d="M36 104 L40 114 M60 108 L60 116 M84 104 L80 114" stroke="#9ecbf0" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  mimic: () => (
    <>
      <rect x="18" y="58" width="84" height="48" rx="6" fill="#8b5a2b" />
      <path d="M18 62 Q60 20 102 62 L102 70 L18 70 Z" fill="#a0692f" />
      <rect x="18" y="66" width="84" height="6" fill="#f5c211" />
      <path d="M24 72 L32 84 L40 72 L48 84 L56 72 L64 84 L72 72 L80 84 L88 72 L96 84 L96 72 Z" fill="#fff" />
      <rect x="54" y="88" width="12" height="12" rx="2" fill="#f5c211" />
      <circle cx="44" cy="52" r="5" fill="#ff4d4d" /><circle cx="76" cy="52" r="5" fill="#ff4d4d" />
      <path d="M50 98 Q60 106 70 98" stroke="#5a1010" strokeWidth="4" fill="none" />
    </>
  ),
  guardian: () => (
    <>
      <rect x="44" y="40" width="32" height="72" rx="8" fill="#6b4a2b" />
      <circle cx="60" cy="36" r="30" fill="#3f8f45" /><circle cx="36" cy="46" r="18" fill="#4fa356" /><circle cx="84" cy="46" r="18" fill="#4fa356" />
      <path d="M44 70 L20 56 M76 70 L100 56 M50 112 L40 116 M70 112 L80 116" stroke="#6b4a2b" strokeWidth="6" strokeLinecap="round" />
      <circle cx="52" cy="66" r="4" fill="#d6ff6b" /><circle cx="68" cy="66" r="4" fill="#d6ff6b" />
      <path d="M52 82 Q60 78 68 82" stroke="#2d1d10" strokeWidth="2.5" fill="none" />
      <circle cx="30" cy="30" r="3" fill="#ff8fc7" /><circle cx="86" cy="24" r="3" fill="#ff8fc7" />
    </>
  ),
  dragon: () => (
    <>
      <path d="M8 60 L34 46 L30 70 Z" fill="#7a1f1f" /><path d="M112 60 L86 46 L90 70 Z" fill="#7a1f1f" />
      <path d="M30 96 Q28 52 60 40 Q92 52 90 96 Q60 112 30 96 Z" fill="#c0392b" />
      <path d="M44 40 L36 18 L52 36 Z M76 40 L84 18 L68 36 Z" fill="#f0e2c4" />
      <path d="M42 64 L54 70 M78 64 L66 70" stroke="#2b0a0a" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="72" r="4" fill="#ffd166" /><circle cx="70" cy="72" r="4" fill="#ffd166" />
      <path d="M46 90 Q60 100 74 90" stroke="#2b0a0a" strokeWidth="3" fill="none" />
      <path d="M56 104 Q60 114 64 104" fill="#ff9f43" />
      <path d="M40 98 L44 104 L48 98 M72 98 L76 104 L80 98" stroke="#f0e2c4" strokeWidth="2" fill="none" />
    </>
  ),
  shadowking: () => (
    <>
      <path d="M22 112 Q26 60 60 46 Q94 60 98 112 Z" fill="#1d1430" />
      <path d="M36 112 Q40 76 60 66 Q80 76 84 112" fill="#2c1f4a" />
      <circle cx="60" cy="50" r="16" fill="#120b20" />
      <path d="M40 34 L46 18 L54 30 L60 12 L66 30 L74 18 L80 34 Z" fill="#c9a227" />
      <circle cx="53" cy="50" r="3.5" fill="#ff3b6b" /><circle cx="67" cy="50" r="3.5" fill="#ff3b6b" />
      <path d="M20 80 Q8 70 14 56 M100 80 Q112 70 106 56" stroke="#3a2a5e" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".8" />
    </>
  ),
  finalguardian: () => (
    <>
      <path d="M14 54 Q30 30 50 54 Z" fill="#fff6d6" opacity=".9" /><path d="M106 54 Q90 30 70 54 Z" fill="#fff6d6" opacity=".9" />
      <path d="M36 110 L42 60 Q60 48 78 60 L84 110 Z" fill="#d9dde6" />
      <path d="M48 110 L52 66 Q60 60 68 66 L72 110 Z" fill="#f5c211" opacity=".85" />
      <rect x="46" y="28" width="28" height="30" rx="6" fill="#e9edf5" />
      <rect x="50" y="38" width="20" height="5" rx="2" fill="#62d0ff" />
      <circle cx="60" cy="20" r="10" fill="none" stroke="#ffd34d" strokeWidth="3" />
      <path d="M96 64 L96 112" stroke="#c9ced8" strokeWidth="4" /><path d="M88 62 L104 62 L96 48 Z" fill="#ffd34d" />
    </>
  ),
};

export function EnemyArt({ assetId, rank, className, title }: SvgProps & { assetId: string; rank: EnemyRank }) {
  const art = ENEMY_ART[assetId] ?? ENEMY_ART.slime;
  return (
    <svg viewBox="0 0 120 120" className={className} role="img" aria-label={title ?? assetId}>
      <ellipse cx="60" cy="114" rx="34" ry="5" fill="#000" opacity=".22" />
      {rank === "elite" && <circle cx="60" cy="70" r="54" fill="none" stroke="#c061cb" strokeWidth="3" strokeDasharray="6 6" opacity=".7" />}
      {art({ rank })}
      {rank === "boss" && <path d="M44 14 L50 4 L56 12 L60 2 L64 12 L70 4 L76 14 Z" fill="#f5c211" stroke="#8a6d0b" strokeWidth="1" transform="translate(0 -2) scale(1)" />}
    </svg>
  );
}

export function GemIcon({ gem, className }: SvgProps & { gem: GemId }) {
  const color = GEMS[gem].color;
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label={GEMS[gem].name}>
      <path d="M6 3 H18 L22 9 L12 22 L2 9 Z" fill={color} stroke="#0003" strokeWidth=".8" />
      <path d="M2 9 H22 M6 3 L9 9 L12 22 L15 9 L18 3 M9 9 L12 3 L15 9" stroke="#fff" strokeOpacity=".55" strokeWidth=".8" fill="none" />
    </svg>
  );
}

const POTION_COLOR: Record<PotionId, string> = { health: "#e5484d", power: "#f5a524", purify: "#3fb8af" };
export function PotionIcon({ potion, className }: SvgProps & { potion: PotionId }) {
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label={potion}>
      <rect x="9" y="2" width="6" height="4" rx="1" fill="#a47148" />
      <path d="M9 6 H15 V9 Q20 11 20 16 Q20 22 12 22 Q4 22 4 16 Q4 11 9 9 Z" fill="#e8eef7" stroke="#0003" strokeWidth=".8" />
      <path d="M5 15 Q12 13 19 15 Q19 21 12 21 Q5 21 5 15 Z" fill={POTION_COLOR[potion]} />
      <circle cx="9" cy="17" r="1.2" fill="#fff" opacity=".7" />
    </svg>
  );
}

/** Biểu tượng vật phẩm theo loại hình (icon) và màu riêng của từng món. */
export function TreasureIcon({ icon, color, className }: SvgProps & { icon: string; color: string }) {
  const shapes: Record<string, React.ReactNode> = {
    quill: <path d="M18 2 Q22 10 10 18 L6 22 L5 21 L9 17 Q10 6 18 2 Z" fill={color} />,
    shield: <path d="M12 2 L20 5 V12 Q20 19 12 22 Q4 19 4 12 V5 Z" fill={color} />,
    amulet: <><path d="M6 2 Q12 10 18 2" stroke={color} strokeWidth="1.5" fill="none" /><circle cx="12" cy="15" r="6" fill={color} /></>,
    bell: <path d="M12 3 Q18 4 18 12 L20 17 H4 L6 12 Q6 4 12 3 Z M10 19 H14 Q14 21 12 21 Q10 21 10 19" fill={color} />,
    lens: <><circle cx="10" cy="10" r="7" fill="none" stroke={color} strokeWidth="2.5" /><path d="M15 15 L21 21" stroke={color} strokeWidth="3" strokeLinecap="round" /></>,
    glove: <path d="M7 22 V10 Q7 6 9 6 V3 H11 V8 H12 V2 H14 V8 H15 V3 H17 V10 L19 8 L20 9 L16 16 V22 Z" fill={color} />,
    bookmark: <path d="M6 2 H18 V22 L12 17 L6 22 Z" fill={color} />,
    ring: <><circle cx="12" cy="14" r="7" fill="none" stroke={color} strokeWidth="2.5" /><path d="M9 4 H15 L12 8 Z" fill={color} /></>,
    armor: <path d="M7 3 L12 5 L17 3 L21 7 L18 10 V21 H6 V10 L3 7 Z" fill={color} />,
    tongue: <path d="M4 8 Q12 2 20 8 Q20 18 12 22 Q4 18 4 8 Z M12 10 V18" fill={color} stroke="#0003" />,
    feather: <path d="M20 2 Q8 4 5 16 L3 21 L4 22 L8 18 Q20 15 20 2 Z" fill={color} />,
    fang: <path d="M6 3 H18 Q18 8 14 21 L12 14 L10 21 Q6 8 6 3 Z" fill={color} />,
    thorns: <path d="M3 12 Q12 4 21 12 Q12 20 3 12 Z M6 8 L4 5 M12 6 V3 M18 8 L20 5 M6 16 L4 19 M18 16 L20 19" fill={color} stroke={color} />,
    sun: <><circle cx="12" cy="12" r="5" fill={color} /><path d="M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19" stroke={color} strokeWidth="2" /></>,
    belt: <><rect x="2" y="9" width="20" height="6" rx="2" fill={color} /><rect x="9" y="8" width="6" height="8" rx="1" fill="none" stroke="#f5c211" strokeWidth="2" /></>,
    rune: <><path d="M12 2 L21 12 L12 22 L3 12 Z" fill={color} /><path d="M12 6 V18 M8 10 L16 14" stroke="#fff" strokeWidth="1.5" /></>,
    crown: <path d="M3 18 L5 7 L9 12 L12 4 L15 12 L19 7 L21 18 Z M3 20 H21" fill={color} stroke={color} />,
    codex: <><rect x="4" y="3" width="16" height="18" rx="2" fill={color} /><path d="M12 7 L13.5 10.5 L17 11 L14.5 13.5 L15 17 L12 15.3 L9 17 L9.5 13.5 L7 11 L10.5 10.5 Z" fill="#fff" /></>,
    heart: <path d="M12 21 Q2 14 4 7 Q7 2 12 7 Q17 2 20 7 Q22 14 12 21 Z" fill={color} />,
  };
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label={icon}>
      {shapes[icon] ?? <circle cx="12" cy="12" r="8" fill={color} />}
    </svg>
  );
}

export function NodeIcon({ kind, className }: SvgProps & { kind: NodeKind }) {
  if (kind === "treasure")
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden>
        <rect x="3" y="10" width="18" height="10" rx="2" fill="#a0692f" /><path d="M3 11 Q12 2 21 11 Z" fill="#c4873f" /><rect x="10" y="12" width="4" height="4" fill="#f5c211" />
      </svg>
    );
  if (kind === "boss")
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden>
        <path d="M3 18 L5 7 L9 12 L12 4 L15 12 L19 7 L21 18 Z" fill="#f5c211" stroke="#8a6d0b" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M5 19 L15 9 M15 9 L13 5 L19 3 L17 9 Z M7 13 L11 17" stroke={kind === "elite" ? "#c061cb" : "#e5e7eb"} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Phông nền theo chủ đề chương: dải màu + bóng cảnh vật. */
export const THEME_STYLE: Record<string, { from: string; to: string; shape: string }> = {
  "Magical Forest": { from: "#123b2b", to: "#2f7a4f", shape: "trees" },
  "Ancient Library": { from: "#2b1d12", to: "#6b4a2b", shape: "shelves" },
  "Crystal Valley": { from: "#16234a", to: "#5b49b8", shape: "crystals" },
  "Forgotten Temple": { from: "#1f2a1c", to: "#5b6b3a", shape: "columns" },
  "Enchanted Castle": { from: "#2a1840", to: "#7a4fa3", shape: "castle" },
  "Desert Kingdom": { from: "#5a3a12", to: "#d9a14a", shape: "dunes" },
  "Ancient Ruins": { from: "#3a3328", to: "#8a7a5c", shape: "columns" },
  "Dark Labyrinth": { from: "#0f1218", to: "#2e3442", shape: "walls" },
  "Cursed City": { from: "#1a1022", to: "#4a2a4f", shape: "castle" },
  "Lost Kingdom": { from: "#2a1c10", to: "#7a5a2b", shape: "castle" },
  "Frozen World": { from: "#1b3350", to: "#8fc3ea", shape: "peaks" },
  "Sky Kingdom": { from: "#3a6ea5", to: "#cfe8ff", shape: "clouds" },
  "Dragon Territory": { from: "#2b0d08", to: "#a33a1f", shape: "peaks" },
  "Shadow Realm": { from: "#07040d", to: "#2a1f45", shape: "walls" },
  "Final Sanctuary": { from: "#3a2f12", to: "#f2d27a", shape: "clouds" },
};

export function ThemeBackdrop({ theme, className }: SvgProps & { theme: string }) {
  const s = THEME_STYLE[theme] ?? THEME_STYLE["Magical Forest"];
  const silhouettes: Record<string, React.ReactNode> = {
    trees: <path d="M0 200 L0 140 L20 100 L40 140 L50 120 L70 70 L90 120 L110 90 L130 140 L150 110 L170 60 L190 110 L210 130 L240 80 L270 130 L300 100 L330 140 L360 90 L400 140 L400 200 Z" />,
    shelves: <path d="M0 200 V60 H60 V200 M80 200 V40 H150 V200 M170 200 V70 H240 V200 M260 200 V50 H330 V200 M350 200 V65 H400 V200 Z M0 100 H400 M0 140 H400" />,
    crystals: <path d="M0 200 L30 120 L50 200 L80 90 L110 200 L150 60 L180 200 L220 110 L250 200 L290 70 L320 200 L360 120 L400 200 Z" />,
    columns: <path d="M20 200 V80 H50 V200 M110 200 V60 H140 V200 M200 200 V90 H230 V200 M290 200 V70 H320 V200 M360 200 V100 H390 V200 Z M0 200 H400 V185 H0 Z" />,
    castle: <path d="M0 200 V130 H40 V100 H55 V130 H90 V70 H105 V60 H120 V70 H135 V130 H180 V90 H200 V50 H220 V90 H240 V130 H290 V100 H305 V130 H350 V110 H400 V200 Z" />,
    dunes: <path d="M0 200 Q60 120 140 160 Q220 110 300 150 Q360 120 400 140 V200 Z" />,
    walls: <path d="M0 200 V90 H60 V140 H120 V70 H180 V130 H240 V80 H300 V150 H360 V100 H400 V200 Z" />,
    peaks: <path d="M0 200 L60 100 L100 150 L170 50 L230 140 L290 80 L340 140 L400 90 V200 Z" />,
    clouds: <path d="M0 200 V160 Q30 130 60 155 Q90 120 130 150 Q170 125 210 155 Q250 120 290 150 Q330 130 360 155 Q385 140 400 150 V200 Z" />,
  };
  return (
    <svg viewBox="0 0 400 200" preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={`bg-${s.shape}-${s.from}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.from} />
          <stop offset="1" stopColor={s.to} />
        </linearGradient>
      </defs>
      <rect width="400" height="200" fill={`url(#bg-${s.shape}-${s.from})`} />
      <g fill="#000" opacity=".28">{silhouettes[s.shape]}</g>
    </svg>
  );
}
