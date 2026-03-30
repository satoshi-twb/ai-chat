import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { isValidUUID } from "@/lib/validation";
import { logError } from "@/lib/logger";
import Conversation from "@/models/Conversation";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");

  if (!sessionId) {
    return NextResponse.json(
      { error: "sessionId は必須です。" },
      { status: 400 }
    );
  }

  if (!isValidUUID(sessionId)) {
    return NextResponse.json(
      { error: "sessionId の形式が不正です。" },
      { status: 400 }
    );
  }

  try {
    await connectToDatabase();
    const conversation = await Conversation.findOne({ sessionId });

    if (!conversation) {
      return NextResponse.json(
        { error: "会話履歴が見つかりません。" },
        { status: 404 }
      );
    }

    return NextResponse.json(conversation);
  } catch (err) {
    logError("会話履歴の取得に失敗しました", "GET /api/conversations", err);
    return NextResponse.json(
      { error: "サーバーエラーが発生しました。" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");

  if (!sessionId) {
    return NextResponse.json(
      { error: "sessionId は必須です。" },
      { status: 400 }
    );
  }

  if (!isValidUUID(sessionId)) {
    return NextResponse.json(
      { error: "sessionId の形式が不正です。" },
      { status: 400 }
    );
  }

  try {
    await connectToDatabase();
    const result = await Conversation.deleteOne({ sessionId });

    if (result.deletedCount === 0) {
      return NextResponse.json(
        { error: "会話履歴が見つかりません。" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    logError("会話履歴の削除に失敗しました", "DELETE /api/conversations", err);
    return NextResponse.json(
      { error: "サーバーエラーが発生しました。" },
      { status: 500 }
    );
  }
}
