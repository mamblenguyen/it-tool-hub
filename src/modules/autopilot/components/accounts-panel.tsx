"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, KeyRound, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { cn } from "@/core/utils";
import { Button } from "@/components/ui/button";
import type { AccountDTO, AccountKind } from "../model";
import { addAccount, deleteAccount, moveAccount, recheckAccount, updateAccount } from "../actions";
import type { Act } from "./task-card";

const inputCls = "h-9 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const KIND: Record<AccountKind, { title: string; intro: string; tokenLabel: string; placeholder: string }> = {
  claude: {
    title: "Tài khoản Claude",
    intro: "Đăng nhập sẵn trên máy worker luôn được dùng đầu tiên. Khi nó (hoặc một tài khoản bên dưới) hết hạn mức, Autopilot tự chuyển sang tài khoản kế tiếp theo thứ tự và làm tiếp việc đang dở.",
    tokenLabel: "Token từ `claude setup-token`",
    placeholder: "sk-ant-oat01-…",
  },
  github: {
    title: "Tài khoản GitHub",
    intro: "Dùng để clone, push và mở PR cho các dự án ngoài tài khoản mặc định của máy worker. Mỗi dự án chọn tài khoản của nó ở phần Dự án.",
    tokenLabel: "Personal access token",
    placeholder: "github_pat_… hoặc ghp_…",
  },
};

const HOWTO: Record<AccountKind, string[]> = {
  claude: [
    "Trên một máy có trình duyệt, đăng nhập đúng tài khoản Claude bạn muốn thêm.",
    "Mở terminal và chạy: claude setup-token",
    "Copy token in ra (dạng sk-ant-oat…) rồi dán vào ô bên trên.",
    "Không dùng API key (sk-ant-api…): loại này tính tiền theo từng token, Autopilot sẽ từ chối.",
  ],
  github: [
    "Vào GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token.",
    "Chọn đúng repo cần dùng (hoặc chọn tổ chức nếu dự án thuộc tổ chức).",
    "Cấp quyền: Contents = Read and write, Pull requests = Read and write, Metadata = Read.",
    "Copy token (hiện đúng một lần) và dán vào ô bên trên. Token cũ dạng classic cần scope repo.",
  ],
};

function StatusBadge({ a }: { a: AccountDTO }) {
  if (!a.enabled) return <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">Đang tắt</span>;
  switch (a.status) {
    case "pending":
      return <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300"><Loader2 className="size-3 animate-spin" /> Đang kiểm tra…</span>;
    case "ok":
      return <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Dùng được</span>;
    case "limited":
      return (
        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Hết hạn mức{a.limitedUntil ? ` · thử lại lúc ${new Date(a.limitedUntil).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}` : ""}
        </span>
      );
    default:
      return <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">Không dùng được</span>;
  }
}

function AccountRow({ a, index, count, act }: { a: AccountDTO; index: number; count: number; act: Act }) {
  return (
    <li className="rounded-lg border bg-background/50 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-col">
          <button type="button" aria-label="Ưu tiên cao hơn" disabled={index === 0} onClick={() => act(() => moveAccount(a.id, "up"))} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
          <button type="button" aria-label="Ưu tiên thấp hơn" disabled={index === count - 1} onClick={() => act(() => moveAccount(a.id, "down"))} className="text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span className="tabular-nums text-xs font-normal text-muted-foreground">#{index + 1}</span> {a.label}
            {a.login && <span className="text-xs font-normal text-muted-foreground">@{a.login}</span>}
            <StatusBadge a={a} />
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Token …{a.hint}
            {a.lastUsedAt && <> · dùng lần cuối {new Date(a.lastUsedAt).toLocaleString("vi-VN")}</>}
          </p>
          {a.lastError && (a.status === "invalid" || a.status === "limited") && <p className="mt-1 break-words text-xs text-destructive">{a.lastError}</p>}
        </div>
        <label className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" checked={a.enabled} onChange={(e) => act(() => updateAccount({ id: a.id, label: a.label, enabled: e.target.checked, priority: a.priority }))} /> Bật
        </label>
        <Button variant="outline" size="sm" onClick={() => act(() => recheckAccount(a.id))}><RefreshCw className="size-3.5" /> Kiểm tra lại</Button>
        <Button variant="ghost" size="icon" aria-label="Xóa tài khoản" onClick={() => confirm(`Xóa tài khoản "${a.label}"? Token sẽ bị xóa khỏi hệ thống.`) && act(() => deleteAccount(a.id))}><Trash2 className="size-4" /></Button>
      </div>
    </li>
  );
}

function AddAccount({ kind, act }: { kind: AccountKind; act: Act }) {
  const k = KIND[kind];
  const [label, setLabel] = useState("");
  const [secret, setSecret] = useState("");
  const [help, setHelp] = useState(false);

  return (
    <div className="mt-3 space-y-2">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          // token chỉ đi từ ô nhập lên server; xóa khỏi ô ngay sau khi gửi
          act(() => addAccount({ kind, label, secret }), () => { setLabel(""); setSecret(""); });
        }}
      >
        <input className={cn(inputCls, "w-44")} placeholder={kind === "claude" ? "Tên (vd. Claude phụ)" : "Tên (vd. GitHub công ty)"} value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={60} />
        <input
          className={cn(inputCls, "min-w-56 flex-1 font-mono text-xs")}
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder={`${k.tokenLabel}: ${k.placeholder}`}
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          required
          minLength={20}
          maxLength={500}
        />
        <Button type="submit"><Plus className="size-4" /> Thêm</Button>
      </form>
      <button type="button" onClick={() => setHelp(!help)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" aria-expanded={help}>
        <ChevronDown className={cn("size-3.5 transition-transform", help && "rotate-180")} /> Cách lấy token
      </button>
      {help && (
        <ol className="list-decimal space-y-1 rounded-lg border bg-card p-3 pl-7 text-xs text-muted-foreground">
          {HOWTO[kind].map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
    </div>
  );
}

function Group({ kind, accounts, act }: { kind: AccountKind; accounts: AccountDTO[]; act: Act }) {
  const list = accounts.filter((a) => a.kind === kind);
  const k = KIND[kind];
  return (
    <div>
      <h3 className="text-sm font-semibold">{k.title}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{k.intro}</p>
      <ul className="mt-2 space-y-2">
        {kind === "claude" && (
          <li className="rounded-lg border border-dashed bg-background/30 p-3 text-sm">
            <span className="font-semibold">Đăng nhập sẵn trên máy worker</span> <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Dùng đầu tiên</span>
            <p className="mt-0.5 text-xs text-muted-foreground">Tài khoản bạn đã đăng nhập bằng <code className="rounded bg-muted px-1 font-mono">claude</code> trên VPS.</p>
          </li>
        )}
        {list.map((a, i) => <AccountRow key={a.id} a={a} index={i} count={list.length} act={act} />)}
        {list.length === 0 && kind === "github" && <li className="text-xs text-muted-foreground">Chưa thêm tài khoản nào. Dự án không chọn tài khoản sẽ dùng đăng nhập GitHub sẵn có trên máy worker.</li>}
      </ul>
      <AddAccount kind={kind} act={act} />
    </div>
  );
}

export function AccountsPanel({ accounts, act }: { accounts: AccountDTO[]; act: Act }) {
  const [open, setOpen] = useState(accounts.length > 0);
  const bad = accounts.filter((a) => a.enabled && (a.status === "invalid" || a.status === "limited")).length;
  return (
    <section className="rounded-xl border bg-card p-4 shadow-xs">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-2 text-left" aria-expanded={open}>
        <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          <KeyRound className="size-3.5" /> Tài khoản Claude &amp; GitHub
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] normal-case tracking-normal">{accounts.length} đã thêm</span>
          {bad > 0 && <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] normal-case tracking-normal text-amber-700 dark:text-amber-300">{bad} cần chú ý</span>}
        </h2>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-3 space-y-6">
          <Group kind="claude" accounts={accounts} act={act} />
          <Group kind="github" accounts={accounts} act={act} />
          <p className="text-xs text-muted-foreground">Token được mã hóa trước khi lưu và không bao giờ hiện lại. Chỉ worker nhận được khi cần dùng.</p>
        </div>
      )}
    </section>
  );
}
