"use client";
// Khối hiện khi người dùng chọn mô hình Gemini (TRẢ PHÍ): cảnh báo phí + nhập / xoá API key RIÊNG của họ.
// Key gửi một lần lên server để lưu theo tài khoản; giao diện không bao giờ nhận lại key.
import { useState } from "react";
import { CircleDollarSign, KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { removeGeminiKey, saveGeminiKey } from "../actions";
import { GEMINI_KEY_URL, GEMINI_PRICING_URL } from "../lib/cloud-models";
import { ConfirmDialog, Notice, toast } from "./ui";

export function GeminiGate({ enabled, hasKey, onChange }: { enabled: boolean; hasKey: boolean; onChange: (hasKey: boolean) => void }) {
  const [key, setKey] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  if (!enabled) return <Notice tone="warn" title="Gemini đang bị tắt">Quản trị đã tắt Gemini trên Hub này. Hãy chọn mô hình FLUX (miễn phí).</Notice>;

  const pricing = (
    <a href={GEMINI_PRICING_URL} target="_blank" rel="noopener noreferrer">
      bảng giá của Google
    </a>
  );

  if (hasKey)
    return (
      <>
        <Notice tone="warn" title="Mô hình TRẢ PHÍ — dùng API key Gemini của bạn">
          <p>
            Mỗi ảnh tạo / sửa bằng Gemini bị <b>Google tính tiền vào tài khoản của key bạn đã nhập</b> (khoảng 1.000đ/ảnh trở lên tuỳ mô hình — xem {pricing}). Hub không trả và không giới hạn chi phí này.
          </p>
          <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => setConfirm(true)}>
            <Trash2 /> Xoá key của tôi
          </Button>
        </Notice>
        <ConfirmDialog
          open={confirm}
          title="Xoá API key Gemini của bạn khỏi Hub?"
          confirmLabel="Xoá key"
          destructive
          onConfirm={async () => {
            const r = await removeGeminiKey();
            if (r.ok) {
              onChange(false);
              toast("Đã xoá key Gemini của bạn.");
            } else toast(r.error.message, "error");
          }}
          onClose={() => setConfirm(false)}
        >
          <p>Bạn sẽ không dùng được mô hình Gemini cho tới khi nhập lại key. Key trên Google không bị ảnh hưởng.</p>
        </ConfirmDialog>
      </>
    );

  async function save() {
    setError(null);
    setBusy(true);
    try {
      const r = await saveGeminiKey(key, accepted);
      if (!r.ok) return setError(r.error.message);
      setKey("");
      onChange(true);
      toast("Đã lưu key Gemini của bạn. Từ giờ mỗi ảnh Gemini sẽ bị Google tính phí.");
    } catch {
      setError("Không lưu được key. Kiểm tra mạng rồi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-amber-900 dark:text-amber-200">
        <CircleDollarSign className="size-4 shrink-0" /> Gemini là mô hình TRẢ PHÍ — cần API key của chính bạn
      </p>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground [&_a]:underline">
        <li>
          Google <b>không cho tạo ảnh ở gói Free</b>: key phải thuộc project đã bật thanh toán. Mỗi ảnh khoảng 1.000đ trở lên tuỳ mô hình — xem {pricing}.
        </li>
        <li>Tiền tính vào tài khoản Google của key bạn nhập. Hub không trả và không chặn được mức chi — hãy đặt giới hạn chi tiêu bên Google.</li>
        <li>
          Lấy key tại{" "}
          <a href={GEMINI_KEY_URL} target="_blank" rel="noopener noreferrer">
            aistudio.google.com/apikey
          </a>
          . Key lưu ở máy chủ Hub theo tài khoản của bạn, chỉ bạn dùng được và không hiện lại.
        </li>
      </ul>
      <div className="flex gap-2">
        <Input type="password" autoComplete="off" spellCheck={false} aria-label="API key Gemini của bạn" placeholder="Dán API key Gemini" value={key} onChange={(e) => setKey(e.target.value.trim())} />
        <Button type="button" onClick={() => void save()} disabled={busy || !accepted || key.length < 20}>
          <KeyRound /> {busy ? "Đang kiểm tra…" : "Lưu key"}
        </Button>
      </div>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" className="mt-0.5 size-4 accent-amber-600" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
        <span>Tôi hiểu việc dùng Gemini sẽ bị Google tính phí vào tài khoản của tôi.</span>
      </label>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">Không muốn tốn phí? Chọn một mô hình FLUX ở danh sách Mô hình.</p>
    </div>
  );
}

/** Nhãn nhóm + danh sách option cho ô chọn mô hình (FLUX miễn phí / Gemini trả phí). */
export const paidLabel = (name: string) => `${name} · trả phí`;
