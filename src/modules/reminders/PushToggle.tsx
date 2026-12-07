"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { enablePush, testPush } from "./actions";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const noop = () => () => {};

function toBytes(base64url: string) {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export function PushToggle({ publicKey }: { publicKey: string }) {
  // đọc khả năng của trình duyệt mà không làm lệch bản render trên server
  const ok = useSyncExternalStore(noop, supported, () => true);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const enable = () =>
    start(async () => {
      setMessage("");
      try {
        if ((await Notification.requestPermission()) !== "granted") {
          setMessage("Bạn đã chặn thông báo. Mở cài đặt trang web trong trình duyệt để cho phép.");
          return;
        }
        const registration = await navigator.serviceWorker.getRegistration();
        if (!registration) {
          setMessage("Ứng dụng chưa sẵn sàng. Tải lại trang rồi thử lại.");
          return;
        }
        const sub =
          (await registration.pushManager.getSubscription()) ??
          (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) }));
        const json = sub.toJSON();
        const saved = await enablePush({ endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth });
        if (!saved.ok) {
          setMessage(saved.error.message);
          return;
        }
        const test = await testPush();
        setMessage(test.ok ? "Đã bật. Bạn sẽ nhận một thông báo thử trên thiết bị này." : test.error.message);
      } catch {
        setMessage("Không bật được thông báo trên trình duyệt này.");
      }
    });

  return (
    <section className="rounded-xl border bg-card p-5 shadow-xs">
      <h2 className="flex items-center gap-2 font-semibold"><Bell className="size-4" /> Thông báo trên điện thoại / máy tính</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Bật trên từng thiết bị muốn nhận. iPhone / iPad: trước tiên bấm Chia sẻ → “Thêm vào màn hình chính”, rồi mở ứng dụng từ biểu tượng đó.
      </p>
      {ok ? (
        <Button type="button" className="mt-3" onClick={enable} disabled={pending}>Bật thông báo trên thiết bị này</Button>
      ) : (
        <p className="mt-3 text-sm text-destructive">Trình duyệt này chưa hỗ trợ thông báo đẩy.</p>
      )}
      {message && <p role="status" className="mt-2 text-sm">{message}</p>}
    </section>
  );
}
