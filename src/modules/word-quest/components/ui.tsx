"use client";

// Thành phần giao diện dùng chung của 365 Word Quest (phong cách sách phép / giấy da).
import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { StatusInstance, TreasureRarity } from "../types";
import css from "./word-quest.module.css";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Parchment({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(css.parchment, "rounded-2xl border-2 border-[#b08a4a] p-4 shadow-lg", className)}>{children}</div>;
}

export function GameButton({ tone = "primary", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "ghost" | "danger" | "gold" }) {
  const tones = {
    primary: "bg-gradient-to-b from-[#7a4fd1] to-[#4f2f9a] text-white border-[#2e1a63] hover:from-[#8a5fe1]",
    gold: "bg-gradient-to-b from-[#f7d774] to-[#d49b1f] text-[#3b2a14] border-[#8a6410] hover:from-[#ffe08a]",
    danger: "bg-gradient-to-b from-[#e0605a] to-[#a8322d] text-white border-[#6b1a17] hover:from-[#ec7068]",
    ghost: "bg-[#fff8e6]/80 text-[#3b2a14] border-[#b08a4a] hover:bg-white",
  };
  return (
    <button
      type="button"
      {...props}
      className={cx("inline-flex items-center justify-center gap-2 rounded-xl border-2 px-4 py-2 text-sm font-bold shadow-sm transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45", tones[tone], className)}
    />
  );
}

export function Bar({ value, max, color, label, className }: { value: number; max: number; color: string; label?: string; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className={cx("relative h-4 overflow-hidden rounded-full border border-black/30 bg-black/40", className)} role="meter" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: color }} />
      <span className="absolute inset-0 grid place-items-center text-[10px] font-bold text-white drop-shadow">{label ?? `${Math.round(value)} / ${max}`}</span>
    </div>
  );
}

const STATUS_STYLE: Record<string, { label: string; color: string }> = {
  poison: { label: "Độc", color: "#2ec27e" },
  burn: { label: "Bỏng", color: "#ff7b39" },
  freeze: { label: "Băng", color: "#62d0ff" },
  stun: { label: "Choáng", color: "#f6d32d" },
  powerDown: { label: "Yếu sức", color: "#9a9996" },
  powerUp: { label: "Cường hoá", color: "#e01b24" },
  weakness: { label: "Suy yếu", color: "#c061cb" },
  lifeLeech: { label: "Hút máu", color: "#a51d2d" },
  shield: { label: "Khiên", color: "#62a0ea" },
  immunity: { label: "Miễn nhiễm", color: "#ffffff" },
  regen: { label: "Hồi phục", color: "#57e389" },
};

export function StatusChips({ statuses }: { statuses: readonly StatusInstance[] }) {
  if (!statuses.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {statuses.map((s) => {
        const style = STATUS_STYLE[s.id] ?? { label: s.id, color: "#fff" };
        return (
          <span key={s.id} className="rounded-md border border-black/30 px-1.5 py-0.5 text-[10px] font-bold text-black" style={{ background: style.color }} title={`${style.label}: còn ${s.turns} lượt`}>
            {style.label} {s.turns < 50 ? s.turns : ""}
          </span>
        );
      })}
    </div>
  );
}

export const RARITY_STYLE: Record<TreasureRarity, { label: string; className: string }> = {
  common: { label: "Thường", className: "bg-stone-200 text-stone-800 border-stone-400" },
  rare: { label: "Hiếm", className: "bg-sky-200 text-sky-900 border-sky-500" },
  epic: { label: "Sử thi", className: "bg-fuchsia-200 text-fuchsia-900 border-fuchsia-500" },
  legendary: { label: "Huyền thoại", className: "bg-amber-200 text-amber-900 border-amber-500" },
};

export function ScreenHeader({ title, subtitle, onBack, backLabel = "Quay lại", right }: { title: string; subtitle?: string; onBack?: () => void; backLabel?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      {onBack && (
        <GameButton tone="ghost" onClick={onBack}>
          ← {backLabel}
        </GameButton>
      )}
      <div className="min-w-0">
        <h2 className="font-serif text-2xl font-bold text-[#fff3d6] drop-shadow">{title}</h2>
        {subtitle && <p className="text-sm text-[#f2e3c2]/85">{subtitle}</p>}
      </div>
      {right && <div className="ml-auto">{right}</div>}
    </div>
  );
}
