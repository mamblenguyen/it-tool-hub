"use client";

import { useState, useTransition } from "react";
import { newAutomationKey } from "@/modules/blog/actions";
import { Button } from "@/components/ui/button";

export function KeyButton({ exists }: { exists: boolean }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Button
        type="button" disabled={pending}
        onClick={() => {
          if (exists && !window.confirm("Tạo khóa mới? Khóa cũ trong n8n sẽ ngừng hoạt động.")) return;
          start(async () => {
            const r = await newAutomationKey();
            if (r.ok) setValue(r.data);
            else setError(r.error.message);
          });
        }}
      >
        {exists ? "Tạo khóa mới" : "Tạo khóa API"}
      </Button>
      {value && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p>Chép dòng dưới vào ô <b>Value</b> của credential “Hub API” trong n8n. Khóa chỉ hiện một lần.</p>
          <code className="mt-2 block break-all rounded bg-muted p-2 font-mono text-xs">Bearer {value}</code>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
