"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/core/errors";

type Action = (fd: FormData) => Promise<ActionResult<unknown>>;

/**
 * Form wrapper for FormData-based Server Actions: shows validation errors,
 * resets on success and refreshes server data.
 */
export function ActionForm({
  action, submitLabel = "Lưu", children, className, resetOnSuccess = true, onSuccess, confirmMessage,
}: {
  action: Action;
  submitLabel?: string;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: (data: unknown) => void;
  /** Return a message to ask for confirmation before submitting (e.g. for destructive modes). */
  confirmMessage?: (fd: FormData) => string | undefined;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ message: string; fields?: Record<string, string> } | null>(null);
  const [done, setDone] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const ask = confirmMessage?.(fd);
        if (ask && !window.confirm(ask)) return;
        start(async () => {
          setError(null);
          setDone(false);
          let res: Awaited<ReturnType<Action>>;
          try {
            res = await action(fd);
          } catch {
            // The request itself failed (network error or an unexpected server error), not a validation problem.
            return setError({ message: "Không gửi được yêu cầu tới máy chủ. Kiểm tra mạng rồi thử lại; nếu vẫn lỗi, hãy báo người quản trị (Vercel → Logs có chi tiết)." });
          }
          if (!res.ok) return setError(res.error);
          setDone(true);
          if (resetOnSuccess) formRef.current?.reset();
          onSuccess?.(res.data);
          router.refresh();
        });
      }}
    >
      {children}
      {error && (
        <div role="alert" className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
          {error.message}
          {error.fields && <ul className="mt-1 list-disc pl-5 text-xs">{Object.entries(error.fields).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul>}
        </div>
      )}
      {done && !error && <p role="status" className="mt-3 text-sm text-emerald-600">Đã lưu.</p>}
      <Button type="submit" className="mt-3" disabled={pending}>
        {pending && <Loader2 className="size-4 animate-spin" />} {submitLabel}
      </Button>
    </form>
  );
}

/** Button that confirms, runs an action with no form data, then refreshes. */
export function ConfirmButton({
  action, label, confirm, variant = "outline", size = "sm", redirectTo,
}: {
  action: () => Promise<ActionResult<unknown>>;
  label: React.ReactNode;
  confirm?: string;
  variant?: "outline" | "destructive" | "ghost" | "default";
  size?: "sm" | "default";
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <Button
        type="button" variant={variant} size={size} disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const res = await action();
            if (!res.ok) return setError(res.error.message);
            setError(null);
            if (redirectTo) router.push(redirectTo);
            router.refresh();
          });
        }}
      >
        {pending && <Loader2 className="size-3.5 animate-spin" />} {label}
      </Button>
      {error && <span role="alert" className="mt-1 text-xs text-destructive">{error}</span>}
    </span>
  );
}
