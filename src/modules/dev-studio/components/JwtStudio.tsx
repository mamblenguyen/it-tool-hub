"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, CheckCircle2, Clock, Copy, KeyRound, ShieldAlert, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Textarea } from "@/components/ui/form";
import { DevStudioPage } from "./DevStudioPage";
import { decodeJwt, verifyJwtHmacSha256, type JwtDecoded } from "../lib/jwt";

const SAMPLE_JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEyMzQ1NiIsIm5hbWUiOiJOZ3V54buFbiBWxINuIEEiLCJlbWFpbCI6ImFkbWluQGl0LXRvb2wtaHViLnZuIiwicm9sZSI6IkFETUlOIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE5OTk5OTk5OTl9.5n8_g_17_QW21AuhQGf_Wn2B7b94pSg27nO2e7t6j5k";

export function JwtStudio() {
  const [token, setToken] = useState(SAMPLE_JWT);
  const [secret, setSecret] = useState("my-super-secret-key-365");
  // Kết quả xác thực gắn với cặp token+secret đã kiểm — suy ra khi render thay vì reset bằng setState trong effect.
  const [verifyResult, setVerifyResult] = useState<{ token: string; secret: string; valid: boolean } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const decoded = useMemo<({ result?: JwtDecoded; error?: string })>(() => {
    if (!token.trim()) return {};
    try {
      return { result: decodeJwt(token) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "JWT không hợp lệ." };
    }
  }, [token]);

  const canVerify = Boolean(decoded.result && secret.trim());
  const verifyStatus =
    canVerify && verifyResult?.token === token && verifyResult.secret === secret ? verifyResult.valid : null;

  useEffect(() => {
    if (!canVerify) return;
    let alive = true;
    verifyJwtHmacSha256(token, secret).then((valid) => {
      if (alive) setVerifyResult({ token, secret, valid });
    });
    return () => {
      alive = false;
    };
  }, [token, secret, canVerify]);

  const copyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <DevStudioPage
      title="JWT Inspector & Verifier"
      description="Giải mã token JSON Web Token (Header, Payload, Signature), kiểm tra hạn sử dụng và xác thực chữ ký HMAC-SHA256 an toàn."
    >
      <div className="space-y-6">
        {/* Token input */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-sm font-semibold flex items-center gap-1.5">
              <KeyRound className="size-4 text-indigo-600 dark:text-indigo-400" /> Nhập chuỗi JWT (Encoded Token)
            </span>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setToken(SAMPLE_JWT)}>
              <Sparkles className="size-3.5" /> Dùng token mẫu
            </Button>
          </div>
          <Textarea
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Dán token dạng header.payload.signature..."
            className="font-mono text-xs leading-relaxed min-h-[90px] resize-y"
            spellCheck={false}
          />
          {decoded.error && (
            <p className="text-xs text-destructive font-medium flex items-center gap-1">
              <ShieldAlert className="size-3.5" /> {decoded.error}
            </p>
          )}
        </div>

        {decoded.result && (
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Header Column */}
            <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-rose-500">Header: Thuật toán &amp; Kiểu</span>
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => copyText(decoded.result!.headerJson, "header")}>
                  {copied === "header" ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                </Button>
              </div>
              <pre className="font-mono text-xs bg-muted/30 p-3 rounded-lg overflow-x-auto text-rose-600 dark:text-rose-400">
                {decoded.result.headerJson}
              </pre>
              <div className="text-xs text-muted-foreground space-y-1 pt-1">
                <p><b>Thuật toán:</b> {String(decoded.result.header.alg ?? "N/A")}</p>
                <p><b>Định dạng:</b> {String(decoded.result.header.typ ?? "JWT")}</p>
              </div>
            </div>

            {/* Payload Column */}
            <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3 lg:col-span-2">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-500">Payload: Dữ liệu (Claims)</span>
                  {decoded.result.status === "valid" && <Badge tone="green">Đang hiệu lực</Badge>}
                  {decoded.result.status === "expired" && <Badge tone="red">Đã hết hạn</Badge>}
                  {decoded.result.status === "not_yet_valid" && <Badge tone="amber">Chưa kích hoạt</Badge>}
                  {decoded.result.status === "no_exp" && <Badge tone="muted">Không có exp</Badge>}
                </div>
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => copyText(decoded.result!.payloadJson, "payload")}>
                  {copied === "payload" ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                </Button>
              </div>

              {/* Status details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-muted/40 p-3 rounded-lg text-xs">
                <div>
                  <span className="text-muted-foreground block">Trạng thái:</span>
                  <span className="font-semibold">{decoded.result.statusText}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Thời điểm hết hạn (exp):</span>
                  <span className="font-semibold">{decoded.result.expiresAt ? decoded.result.expiresAt.toLocaleString("vi-VN") : "Không có"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Thời điểm tạo (iat):</span>
                  <span className="font-semibold">{decoded.result.issuedAt ? decoded.result.issuedAt.toLocaleString("vi-VN") : "Không có"}</span>
                </div>
              </div>

              <pre className="font-mono text-xs bg-muted/30 p-3 rounded-lg overflow-x-auto text-indigo-600 dark:text-indigo-300">
                {decoded.result.payloadJson}
              </pre>
            </div>
          </div>
        )}

        {/* Signature Verification */}
        {decoded.result && (
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" /> Xác thực chữ ký (Signature Verification)
              </span>
              {verifyStatus === true && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="size-4" /> Chữ ký hợp lệ
                </span>
              )}
              {verifyStatus === false && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-destructive">
                  <XCircle className="size-4" /> Chữ ký không khớp với secret này
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">HMAC Secret Key (dùng cho thuật toán HS256):</label>
                <Input
                  type="text"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="Nhập secret key để kiểm tra chữ ký..."
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="rounded bg-muted/20 p-2.5 text-xs text-muted-foreground font-mono break-all">
              <b>Signature: </b>{decoded.result.signature}
            </div>
          </div>
        )}
      </div>
    </DevStudioPage>
  );
}
