"use client";

import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";

export function Feedback({ documentId }: { documentId: string }) {
  const [state, setState] = useState<"idle" | "comment" | "sent" | "error">("idle");
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");

  async function send(h: boolean, text?: string) {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId, helpful: h, comment: text }),
    });
    setState(res.ok ? "sent" : "error");
  }

  if (state === "sent") return <p className="text-sm text-muted-foreground">Cảm ơn phản hồi của bạn!</p>;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Trang này có hữu ích không?</span>
        <Button variant="outline" size="sm" onClick={() => send(true)}><ThumbsUp className="size-3.5" /> Có</Button>
        <Button variant="outline" size="sm" onClick={() => { setHelpful(false); setState("comment"); }}><ThumbsDown className="size-3.5" /> Không</Button>
      </div>
      {state === "comment" && (
        <div className="max-w-md space-y-2">
          <Textarea rows={3} maxLength={1000} placeholder="Chúng tôi nên cải thiện điều gì?" value={comment} onChange={(e) => setComment(e.target.value)} />
          <Button size="sm" onClick={() => send(helpful ?? false, comment)}>Gửi</Button>
        </div>
      )}
      {state === "error" && <p className="text-destructive">Không gửi được, vui lòng thử lại sau.</p>}
    </div>
  );
}
