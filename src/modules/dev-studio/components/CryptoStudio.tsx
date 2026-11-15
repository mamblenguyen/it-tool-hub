"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Dices, Key, Lock, RefreshCw, Shield, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Input, Select, Textarea } from "@/components/ui/form";
import { DevStudioPage } from "./DevStudioPage";
import { bcryptCompare, bcryptHash, generateNanoid, generatePassword, generateUuid, md5, sha, type PasswordOptions } from "../lib/crypto";

export function CryptoStudio() {
  const [input, setInput] = useState("admin123");
  // Kết quả hash gắn với input đã tính — giá trị hiển thị được suy ra khi render, không setState đồng bộ trong effect.
  const [hashResult, setHashResult] = useState<{ input: string; md5: string; sha1: string; sha256: string; sha512: string } | null>(null);
  const hashes =
    input && hashResult?.input === input ? hashResult : { md5: "", sha1: "", sha256: "", sha512: "" };

  // Bcrypt states
  const [bcryptRounds, setBcryptRounds] = useState(10);
  const [bcryptResult, setBcryptResult] = useState("");
  const [bcryptLoading, setBcryptLoading] = useState(false);
  const [verifyHash, setVerifyHash] = useState("");
  const [verifyPlain, setVerifyPlain] = useState("");
  const [verifyMatch, setVerifyMatch] = useState<boolean | null>(null);

  // Generator states
  const [uuids, setUuids] = useState<string[]>([generateUuid(), generateUuid()]);
  const [nanoid, setNanoid] = useState(generateNanoid());
  const [pwdOptions, setPwdOptionsState] = useState<PasswordOptions>({
    length: 16,
    lowercase: true,
    uppercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
  });
  const [generatedPwd, setGeneratedPwd] = useState(() => generatePassword(pwdOptions));
  // Đổi tuỳ chọn thì sinh lại mật khẩu ngay trong event handler (thay cho useEffect).
  const setPwdOptions = (next: PasswordOptions) => {
    setPwdOptionsState(next);
    setGeneratedPwd(generatePassword(next));
  };
  const [copied, setCopied] = useState<string | null>(null);

  // Calculate standard hashes
  useEffect(() => {
    if (!input) return;
    let alive = true;

    const md5Val = md5(input);
    Promise.all([
      sha(input, "SHA-1"),
      sha(input, "SHA-256"),
      sha(input, "SHA-512"),
    ]).then(([s1, s256, s512]) => {
      if (!alive) return;
      setHashResult({
        input,
        md5: md5Val,
        sha1: s1,
        sha256: s256,
        sha512: s512,
      });
    });

    return () => {
      alive = false;
    };
  }, [input]);

  const copyText = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleBcryptHash = async () => {
    if (!input) return;
    setBcryptLoading(true);
    try {
      const res = await bcryptHash(input, bcryptRounds);
      setBcryptResult(res);
      setVerifyHash(res);
      setVerifyPlain(input);
    } finally {
      setBcryptLoading(false);
    }
  };

  const handleBcryptVerify = async () => {
    if (!verifyHash || !verifyPlain) return;
    const match = await bcryptCompare(verifyPlain, verifyHash);
    setVerifyMatch(match);
  };

  return (
    <DevStudioPage
      title="Băm mật khẩu (Hash) &amp; Bộ sinh ID / Khóa bảo mật"
      description="Tạo và kiểm tra hash MD5, SHA-1, SHA-256, SHA-512, Bcrypt và sinh chuỗi bảo mật ngẫu nhiên (UUID v4, NanoID, Password mạnh)."
    >
      <div className="space-y-6">
        {/* Section 1: Standard Hashes */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-sm font-semibold flex items-center gap-1.5">
              <Shield className="size-4 text-indigo-600 dark:text-indigo-400" /> Tính toán mã băm (Cryptographic Hash)
            </span>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Chuỗi văn bản cần băm (Input text):</label>
            <Input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Nhập chuỗi văn bản..."
              className="font-mono text-sm"
            />
          </div>

          <div className="grid gap-3">
            {[
              { label: "MD5 (128-bit)", val: hashes.md5 },
              { label: "SHA-1 (160-bit)", val: hashes.sha1 },
              { label: "SHA-256 (256-bit chuẩn)", val: hashes.sha256 },
              { label: "SHA-512 (512-bit an toàn cao)", val: hashes.sha512 },
            ].map((h) => (
              <div key={h.label} className="rounded-lg border bg-muted/20 p-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-muted-foreground">{h.label}</span>
                  <button
                    type="button"
                    className="hover:text-foreground inline-flex items-center gap-1 text-indigo-600"
                    onClick={() => copyText(h.val, h.label)}
                    disabled={!h.val}
                  >
                    {copied === h.label ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                    {copied === h.label ? "Đã chép" : "Sao chép"}
                  </button>
                </div>
                <div className="font-mono text-xs text-foreground break-all font-medium select-all">
                  {h.val || "..."}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 2: Bcrypt & Matcher */}
        <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b pb-2">
            <span className="text-sm font-semibold flex items-center gap-1.5">
              <Lock className="size-4 text-amber-600 dark:text-amber-400" /> Bcrypt Hash &amp; Matcher (Chuẩn lưu trữ mật khẩu CSDL)
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Generate Bcrypt */}
            <div className="space-y-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tạo Bcrypt Hash</span>
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Cost rounds:</label>
                <Select
                  value={String(bcryptRounds)}
                  onChange={(e) => setBcryptRounds(Number(e.target.value))}
                  className="h-8 w-24 text-xs font-medium"
                >
                  {[4, 6, 8, 10, 11, 12].map((r) => (
                    <option key={r} value={r}>
                      {r} rounds
                    </option>
                  ))}
                </Select>
                <Button size="sm" onClick={handleBcryptHash} disabled={bcryptLoading || !input}>
                  {bcryptLoading ? "Đang tính..." : "Băm bằng Bcrypt"}
                </Button>
              </div>

              {bcryptResult && (
                <div className="rounded-lg border bg-muted/20 p-2.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-muted-foreground">Kết quả Bcrypt Hash:</span>
                    <button
                      type="button"
                      className="text-indigo-600 hover:underline"
                      onClick={() => copyText(bcryptResult, "bcrypt")}
                    >
                      {copied === "bcrypt" ? "Đã chép" : "Sao chép"}
                    </button>
                  </div>
                  <div className="font-mono text-xs text-foreground break-all select-all font-medium">
                    {bcryptResult}
                  </div>
                </div>
              )}
            </div>

            {/* Verify Bcrypt */}
            <div className="space-y-2 border-t pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">So khớp mật khẩu với Hash (Verify)</span>
              <Input
                type="text"
                placeholder="Mật khẩu cần thử (Plaintext)..."
                value={verifyPlain}
                onChange={(e) => {
                  setVerifyPlain(e.target.value);
                  setVerifyMatch(null);
                }}
                className="font-mono text-xs"
              />
              <Input
                type="text"
                placeholder="Chuỗi Bcrypt hash ($2a$ hoặc $2b$)..."
                value={verifyHash}
                onChange={(e) => {
                  setVerifyHash(e.target.value);
                  setVerifyMatch(null);
                }}
                className="font-mono text-xs"
              />
              <div className="flex items-center gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={handleBcryptVerify} disabled={!verifyPlain || !verifyHash}>
                  Kiểm tra trùng khớp
                </Button>
                {verifyMatch === true && (
                  <Badge tone="green">Mật khẩu KHỚP chính xác!</Badge>
                )}
                {verifyMatch === false && (
                  <Badge tone="red">Mật khẩu KHÔNG KHỚP!</Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: UUID, NanoID & Strong Password Generator */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* UUID & NanoID */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <Key className="size-4 text-emerald-600" /> Bộ sinh UUID &amp; NanoID
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  setUuids([generateUuid(), generateUuid(), generateUuid()]);
                  setNanoid(generateNanoid());
                }}
              >
                <RefreshCw className="size-3.5" /> Tạo lại
              </Button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="text-xs font-medium text-muted-foreground block mb-1">UUID v4:</span>
                <div className="space-y-1.5">
                  {uuids.map((id, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input readOnly value={id} className="font-mono text-xs bg-muted/20" />
                      <Button size="sm" variant="outline" className="h-9 px-2" onClick={() => copyText(id, `uuid-${idx}`)}>
                        {copied === `uuid-${idx}` ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-xs font-medium text-muted-foreground block mb-1">NanoID (URL-safe):</span>
                <div className="flex items-center gap-2">
                  <Input readOnly value={nanoid} className="font-mono text-xs bg-muted/20" />
                  <Button size="sm" variant="outline" className="h-9 px-2" onClick={() => copyText(nanoid, "nanoid")}>
                    {copied === "nanoid" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Random Password Generator */}
          <div className="rounded-xl border bg-card p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b pb-2">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <Dices className="size-4 text-purple-600" /> Sinh mật khẩu mạnh ngẫu nhiên
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => setGeneratedPwd(generatePassword(pwdOptions))}
              >
                <RefreshCw className="size-3.5" /> Mật khẩu mới
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Input readOnly value={generatedPwd} className="font-mono text-sm font-semibold bg-muted/20 text-purple-600 dark:text-purple-400" />
              <Button size="sm" variant="outline" className="h-9 px-3" onClick={() => copyText(generatedPwd, "pwd")}>
                {copied === "pwd" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              </Button>
            </div>

            <div className="space-y-2 text-xs pt-1">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Độ dài mật khẩu ({pwdOptions.length} ký tự):</span>
                <input
                  type="range"
                  min={8}
                  max={48}
                  value={pwdOptions.length}
                  onChange={(e) => setPwdOptions({ ...pwdOptions, length: Number(e.target.value) })}
                  className="w-32 accent-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwdOptions.uppercase}
                    onChange={(e) => setPwdOptions({ ...pwdOptions, uppercase: e.target.checked })}
                    className="size-3.5 rounded accent-purple-600"
                  />
                  <span>Chữ hoa (A-Z)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwdOptions.lowercase}
                    onChange={(e) => setPwdOptions({ ...pwdOptions, lowercase: e.target.checked })}
                    className="size-3.5 rounded accent-purple-600"
                  />
                  <span>Chữ thường (a-z)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwdOptions.numbers}
                    onChange={(e) => setPwdOptions({ ...pwdOptions, numbers: e.target.checked })}
                    className="size-3.5 rounded accent-purple-600"
                  />
                  <span>Chữ số (0-9)</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwdOptions.symbols}
                    onChange={(e) => setPwdOptions({ ...pwdOptions, symbols: e.target.checked })}
                    className="size-3.5 rounded accent-purple-600"
                  />
                  <span>Ký tự đặc biệt (!@#$)</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    </DevStudioPage>
  );
}
