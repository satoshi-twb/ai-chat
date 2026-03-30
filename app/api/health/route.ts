import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { logError } from "@/lib/logger";

export async function GET() {
  try {
    await connectToDatabase();
    return NextResponse.json({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logError("MongoDB 接続確認に失敗しました", "GET /api/health", err);
    return NextResponse.json(
      { status: "error", message: "データベースに接続できません。" },
      { status: 503 }
    );
  }
}
