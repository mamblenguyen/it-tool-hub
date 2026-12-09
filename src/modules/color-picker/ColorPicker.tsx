"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Copy, Pipette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { useLocalState } from "../local-state";
import { contrast, harmonies, hslString, parseHex, parseHsl, parseRgb, readableText, rgbString, rgbToHsl, hslToRgb, shades, toHex, type Rgb } from "./color";

const INITIAL = { hex: "#1d4ed8", recent: [] as string[] };

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

const noop = () => () => {};
/** Trình duyệt có công cụ lấy màu từ màn hình không (server luôn trả false để khớp lần vẽ đầu). */
function useEyeDropper(): EyeDropperCtor | undefined {
  const has = useSyncExternalStore(noop, () => "EyeDropper" in window, () => false);
  return has ? (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper : undefined;
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={`Sao chép ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        } catch {
          /* trình duyệt không cho ghi clipboard */
        }
      }}
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}
      {done ? "Đã chép" : "Chép"}
    </Button>
  );
}

function Swatch({ hex, onPick }: { hex: string; onPick: (hex: string) => void }) {
  return (
    <button type="button" onClick={() => onPick(hex)} title={hex} aria-label={`Chọn màu ${hex}`} className="group flex flex-col items-center gap-1">
      <span className="block size-12 rounded-lg border shadow-xs transition-transform group-hover:scale-105" style={{ background: hex }} />
      <span className="font-mono text-[11px] text-muted-foreground">{hex}</span>
    </button>
  );
}

export function ColorPicker({ userId }: { userId: string }) {
  const [state, setState] = useLocalState(`color-picker:${userId}`, INITIAL);
  const rgb: Rgb = parseHex(state.hex) ?? { r: 29, g: 78, b: 216 };
  const hex = toHex(rgb);
  const hsl = rgbToHsl(rgb);
  // ô gõ tay: giữ chữ người dùng đang gõ cho tới khi hợp lệ
  const [typed, setTyped] = useState<{ field: "hex" | "rgb" | "hsl" | null; text: string }>({ field: null, text: "" });
  const [error, setError] = useState("");

  const commit = (next: Rgb) => {
    const h = toHex(next);
    setState({ hex: h, recent: [h, ...state.recent.filter((x) => x !== h)].slice(0, 12) });
    setTyped({ field: null, text: "" });
    setError("");
  };

  const onType = (field: "hex" | "rgb" | "hsl", text: string) => {
    setTyped({ field, text });
    const parsed = field === "hex" ? parseHex(text) : field === "rgb" ? parseRgb(text) : (() => { const h = parseHsl(text); return h ? hslToRgb(h) : null; })();
    if (parsed) commit(parsed);
    else setError(text.trim() ? "Chưa đúng định dạng" : "");
  };
  const shown = (field: "hex" | "rgb" | "hsl", value: string) => (typed.field === field ? typed.text : value);

  const EyeDropper = useEyeDropper();
  const pickFromScreen = async () => {
    if (!EyeDropper) return;
    try {
      const r = await new EyeDropper().open();
      const p = parseHex(r.sRGBHex);
      if (p) commit(p);
    } catch {
      /* người dùng bấm Esc */
    }
  };

  const text = readableText(rgb);
  const onWhite = contrast(rgb, { r: 255, g: 255, b: 255 });
  const onBlack = contrast(rgb, { r: 0, g: 0, b: 0 });
  const rows: { field: "hex" | "rgb" | "hsl"; label: string; value: string }[] = [
    { field: "hex", label: "HEX", value: hex },
    { field: "rgb", label: "RGB", value: rgbString(rgb) },
    { field: "hsl", label: "HSL", value: hslString(hsl) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-[320px_1fr]">
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex h-40 items-center justify-center rounded-lg border text-lg font-semibold shadow-inner" style={{ background: hex, color: text }}>
            {hex.toUpperCase()}
          </div>
          <div className="flex items-center gap-3">
            <input aria-label="Chọn màu" type="color" value={hex} onChange={(e) => commit(parseHex(e.target.value) ?? rgb)} className="h-10 w-16 cursor-pointer rounded border bg-transparent p-0.5" />
            {EyeDropper ? (
              <Button type="button" variant="outline" onClick={pickFromScreen}>
                <Pipette className="size-4" /> Lấy màu trên màn hình
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Trình duyệt này chưa hỗ trợ lấy màu từ màn hình (Chrome, Edge có).</span>
            )}
          </div>
        </section>

        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
          {rows.map((r) => (
            <div key={r.field} className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor={`cp-${r.field}`}>{r.label}</Label>
                <Input id={`cp-${r.field}`} className="font-mono" value={shown(r.field, r.value)} onChange={(e) => onType(r.field, e.target.value)} aria-invalid={typed.field === r.field && !!error} spellCheck={false} />
              </div>
              <CopyButton value={r.value} label={r.label} />
            </div>
          ))}
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <p className="text-xs text-muted-foreground">Gõ vào một ô, hai ô còn lại tự đổi theo. Ví dụ HEX: #1d4ed8 · RGB: 29, 78, 216 · HSL: 224, 76%, 48%.</p>
          <div className="grid grid-cols-2 gap-3 pt-1 text-sm">
            <div className="rounded-lg border p-3" style={{ background: hex, color: "#ffffff" }}>Chữ trắng · {onWhite}:1 {onWhite >= 4.5 ? "✓ dễ đọc" : "✗ khó đọc"}</div>
            <div className="rounded-lg border p-3" style={{ background: hex, color: "#000000" }}>Chữ đen · {onBlack}:1 {onBlack >= 4.5 ? "✓ dễ đọc" : "✗ khó đọc"}</div>
          </div>
        </section>
      </div>

      <section className="space-y-4 rounded-xl border bg-card p-5 shadow-xs">
        <h2 className="font-semibold">Sắc độ cùng tông</h2>
        <div className="flex flex-wrap gap-3">{shades(rgb).map((c) => <Swatch key={c} hex={c} onPick={(h) => commit(parseHex(h)!)} />)}</div>
        <h2 className="pt-2 font-semibold">Phối màu</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {Object.entries(harmonies(rgb)).map(([name, list]) => (
            <div key={name}>
              <p className="mb-2 text-sm text-muted-foreground">{name}</p>
              <div className="flex flex-wrap gap-3">{list.map((c) => <Swatch key={c} hex={c} onPick={(h) => commit(parseHex(h)!)} />)}</div>
            </div>
          ))}
        </div>
      </section>

      {state.recent.length > 0 && (
        <section className="space-y-3 rounded-xl border bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Màu đã chọn gần đây</h2>
            <Button type="button" variant="ghost" size="sm" onClick={() => setState({ hex: state.hex, recent: [] })}>Xóa lịch sử</Button>
          </div>
          <div className="flex flex-wrap gap-3">{state.recent.map((c) => <Swatch key={c} hex={c} onPick={(h) => commit(parseHex(h)!)} />)}</div>
        </section>
      )}
      <p className="text-xs text-muted-foreground">Màu lưu trên trình duyệt này, không gửi đi đâu.</p>
    </div>
  );
}
