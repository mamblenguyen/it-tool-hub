import { NextResponse } from "next/server";
import { AppError } from "@/core/errors";

export function multiplayerError(error: unknown) {
  if (error instanceof AppError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error("Battleship multiplayer error", error);
  return NextResponse.json({ error: "Lỗi hệ thống" }, { status: 500 });
}
