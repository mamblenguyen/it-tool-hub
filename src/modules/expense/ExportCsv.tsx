"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ExportCsv({ rows, name }: { rows: string[][]; name: string }) {
  const download = () => {
    // ô bắt đầu bằng = + - @ bị Excel hiểu là công thức: thêm dấu nháy để giữ là chữ
    const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
    const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <Button type="button" variant="outline" size="sm" onClick={download}>
      <Download className="size-4" /> Xuất Excel (CSV)
    </Button>
  );
}
