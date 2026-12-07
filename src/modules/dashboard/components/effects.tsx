"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Mưa ký tự kiểu Matrix chạy mờ phía sau cả trang. Tự dừng khi tab bị ẩn và không chạy nếu người dùng tắt hiệu ứng chuyển động. */
export function MatrixRain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || reduced()) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF<>/{}$#";
    const SIZE = 16;
    let cols = 0;
    let drops: number[] = [];
    const resize = () => {
      canvas.width = host.clientWidth;
      canvas.height = Math.min(host.clientHeight, 1400);
      cols = Math.ceil(canvas.width / SIZE);
      drops = Array.from({ length: cols }, () => Math.random() * -40);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    let last = 0;
    let raf = 0;
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || t - last < 60) return;
      last = t;
      ctx.fillStyle = "rgba(4, 12, 8, 0.16)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = `${SIZE}px monospace`;
      for (let i = 0; i < cols; i++) {
        const ch = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        ctx.fillStyle = Math.random() > 0.97 ? "#d6ffe6" : "#19d35f";
        ctx.fillText(ch, i * SIZE, drops[i] * SIZE);
        if (drops[i] * SIZE > canvas.height && Math.random() > 0.975) drops[i] = 0;
        drops[i] += 1;
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);
  return <canvas ref={ref} aria-hidden className="hx-only pointer-events-none absolute left-0 top-0 -z-10 opacity-[0.14]" />;
}

/** Nhật ký khởi động: hiện lần lượt từng dòng, chỉ chạy hiệu ứng một lần mỗi phiên trình duyệt. */
export function BootLog({ lines }: { lines: { tag: "OK" | "WARN" | "FAIL" | "INFO"; text: string }[] }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const seen = sessionStorage.getItem("hx-boot") === "1";
    if (seen || reduced()) {
      const t = setTimeout(() => setShown(lines.length), 0);
      return () => clearTimeout(t);
    }
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setShown(i);
      if (i >= lines.length) {
        clearInterval(id);
        sessionStorage.setItem("hx-boot", "1");
      }
    }, 170);
    return () => clearInterval(id);
  }, [lines.length]);
  const tone = { OK: "text-[var(--hx-green)]", WARN: "text-[var(--hx-amber)]", FAIL: "text-[var(--hx-red)]", INFO: "text-[var(--hx-cyan)]" };
  return (
    <ul className="space-y-0.5 text-[0.7rem] leading-relaxed" aria-label="Nhật ký khởi động">
      {lines.slice(0, shown).map((l, i) => (
        <li key={i} className="whitespace-pre-wrap break-words">
          <span className="text-muted-foreground">[</span>
          <span className={tone[l.tag]}>{l.tag.padStart(4, " ")}</span>
          <span className="text-muted-foreground">]</span> {l.text}
        </li>
      ))}
      {shown < lines.length && <li className="hx-caret text-muted-foreground">booting</li>}
    </ul>
  );
}

type Mod = { key: string; name: string; href: string };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "");

/** Terminal nhỏ: gõ `help` để xem lệnh, `open <tên module>` để chuyển trang. */
export function MiniTerminal({ modules, user }: { modules: Mod[]; user: string }) {
  const router = useRouter();
  const [lines, setLines] = useState<string[]>(["Gõ 'help' để xem danh sách lệnh."]);
  const [value, setValue] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [lines]);

  const find = (q: string) => {
    const n = norm(q);
    return n ? modules.find((m) => norm(m.key) === n) ?? modules.find((m) => norm(m.name).includes(n) || norm(m.key).includes(n)) : undefined;
  };

  const run = (raw: string) => {
    const [cmd, ...rest] = raw.trim().split(/\s+/);
    const arg = rest.join(" ");
    const out: string[] = [];
    switch ((cmd ?? "").toLowerCase()) {
      case "":
        break;
      case "help":
        out.push("help          danh sách lệnh", "ls            liệt kê module bạn dùng được", "open <tên>    mở module (vd: open tasks)", "whoami        tài khoản hiện tại", "date          giờ Việt Nam", "clear         xóa màn hình", "sudo ...      thử vận may");
        break;
      case "ls":
        out.push(...modules.map((m) => `${m.key.padEnd(16)} ${m.name}`));
        break;
      case "whoami":
        out.push(user);
        break;
      case "date":
        out.push(new Intl.DateTimeFormat("vi-VN", { dateStyle: "full", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()));
        break;
      case "clear":
        setLines([]);
        return;
      case "sudo":
        out.push("Bạn không nằm trong sudoers. Sự cố này sẽ được báo cáo. (đùa thôi)");
        break;
      case "open":
      case "cd":
      case "goto": {
        const m = find(arg);
        if (!m) out.push(`không tìm thấy module '${arg}'. Gõ 'ls' để xem danh sách.`);
        else {
          out.push(`đang mở ${m.name}...`);
          router.push(m.href);
        }
        break;
      }
      default: {
        const m = find(cmd);
        if (m && !arg) {
          out.push(`đang mở ${m.name}...`);
          router.push(m.href);
        } else out.push(`${cmd}: không có lệnh này. Gõ 'help'.`);
      }
    }
    setLines((l) => [...l, `$ ${raw}`, ...out].slice(-60));
  };

  return (
    <div className="flex h-full min-h-40 flex-col" onClick={(e) => (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus()}>
      <div className="max-h-44 flex-1 space-y-0.5 overflow-y-auto pr-1 text-[0.7rem] leading-relaxed text-muted-foreground" aria-live="polite">
        {lines.map((l, i) => (
          <p key={i} className={l.startsWith("$ ") ? "text-foreground" : undefined}>
            {l}
          </p>
        ))}
        <div ref={end} />
      </div>
      <form
        className="mt-2 flex items-center gap-2 border-t border-dashed pt-2 text-xs"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) setHistory((h) => [value, ...h].slice(0, 30));
          setCursor(-1);
          run(value);
          setValue("");
        }}
      >
        <span className="shrink-0 text-[var(--hx-green)]">$</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" && history.length) {
              e.preventDefault();
              const n = Math.min(cursor + 1, history.length - 1);
              setCursor(n);
              setValue(history[n]);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              const n = cursor - 1;
              setCursor(n);
              setValue(n >= 0 ? history[n] : "");
            }
          }}
          spellCheck={false}
          autoComplete="off"
          aria-label="Dòng lệnh"
          placeholder="gõ lệnh… (help)"
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground/60"
        />
      </form>
    </div>
  );
}
