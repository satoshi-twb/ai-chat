import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { createChatStream, getSystemPrompt } from "@/lib/anthropic";
import type { ChatMessage, ContentBlock, ImageMediaType } from "@/lib/anthropic";
import {
  isValidUUID,
  MAX_MESSAGE_LENGTH,
  MAX_HISTORY_MESSAGES,
  MAX_IMAGE_SIZE_BYTES,
  isAllowedImageType,
} from "@/lib/validation";
import { checkRateLimit } from "@/lib/rateLimit";
import { logError } from "@/lib/logger";
import Conversation from "@/models/Conversation";
import type { IMessage } from "@/models/Conversation";

function getClientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  // 1. レート制限チェック
  const ip = getClientIp(req);
  const rateLimit = checkRateLimit(ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "リクエストが多すぎます。しばらく待ってから再試行してください。" },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(rateLimit.retryAfterMs / 1000)),
        },
      }
    );
  }

  // 2. リクエストボディのパース・バリデーション
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "リクエストボディが不正です。" },
      { status: 400 }
    );
  }

  const { sessionId, message, image } = body as Record<string, unknown>;

  if (!sessionId || typeof sessionId !== "string") {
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

  if (message !== undefined && typeof message !== "string") {
    return NextResponse.json(
      { error: "message の形式が不正です。" },
      { status: 400 }
    );
  }

  const messageText = typeof message === "string" ? message : "";

  if (messageText.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: `メッセージは ${MAX_MESSAGE_LENGTH} 文字以内で入力してください。` },
      { status: 400 }
    );
  }

  // 画像バリデーション
  let imageAttachment: { data: string; mimeType: ImageMediaType } | null = null;
  if (image !== undefined) {
    if (typeof image !== "object" || image === null) {
      return NextResponse.json({ error: "image の形式が不正です。" }, { status: 400 });
    }
    const { data, mimeType } = image as Record<string, unknown>;
    if (typeof data !== "string" || typeof mimeType !== "string") {
      return NextResponse.json({ error: "image の形式が不正です。" }, { status: 400 });
    }
    if (!isAllowedImageType(mimeType)) {
      return NextResponse.json(
        { error: "対応していない画像形式です。JPEG / PNG / GIF / WebP を使用してください。" },
        { status: 400 }
      );
    }
    // base64 からバイト数を概算して上限チェック
    const approxBytes = Math.ceil((data.length * 3) / 4);
    if (approxBytes > MAX_IMAGE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `画像は ${MAX_IMAGE_SIZE_BYTES / 1024 / 1024}MB 以下にしてください。` },
        { status: 400 }
      );
    }
    imageAttachment = { data, mimeType };
  }

  // テキストも画像もない場合は拒否
  if (!messageText && !imageAttachment) {
    return NextResponse.json(
      { error: "message または image は必須です。" },
      { status: 400 }
    );
  }

  // 3. DB接続と会話履歴の取得
  try {
    await connectToDatabase();
  } catch (err) {
    logError("DB 接続に失敗しました", "POST /api/chat", err);
    return NextResponse.json(
      { error: "データベース接続に失敗しました。" },
      { status: 500 }
    );
  }

  const conversation =
    (await Conversation.findOne({ sessionId })) ??
    new Conversation({ sessionId, messages: [] });

  // 4. Anthropic に送信するメッセージ履歴を構築
  const historyMessages: ChatMessage[] = conversation.messages.map(
    (m: IMessage) => ({ role: m.role, content: m.content })
  );

  // 今回のユーザーメッセージ: 画像があればマルチモーダル、テキストのみなら文字列
  const userContent: ContentBlock[] = [];
  if (imageAttachment) {
    userContent.push({
      type: "image",
      source: {
        type: "base64",
        media_type: imageAttachment.mimeType,
        data: imageAttachment.data,
      },
    });
  }
  if (messageText) {
    userContent.push({ type: "text", text: messageText });
  }

  const allMessages: ChatMessage[] = [
    ...historyMessages,
    {
      role: "user",
      content: imageAttachment ? userContent : messageText,
    },
  ];

  // 5. Anthropic ストリーミング API 呼び出し
  let anthropicStream: AsyncIterable<{ type: string; delta?: { type: string; text?: string } }>;
  try {
    anthropicStream = await createChatStream(allMessages, getSystemPrompt());
  } catch (err) {
    logError("Anthropic API 呼び出しに失敗しました", "POST /api/chat", err);
    return NextResponse.json(
      { error: "AI サービスへの接続に失敗しました。" },
      { status: 500 }
    );
  }

  // 6. ReadableStream でクライアントへストリーミング返却
  const encoder = new TextEncoder();
  let fullContent = "";

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of anthropicStream) {
          if (
            event.type === "content_block_delta" &&
            event.delta?.type === "text_delta" &&
            event.delta.text !== undefined
          ) {
            fullContent += event.delta.text;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }

        // ストリーム完了後に MongoDB へ保存
        // 画像は MongoDB に保存しない（サイズ制約のため、テキストのみ保存）
        conversation.messages.push(
          { role: "user", content: messageText, timestamp: new Date() },
          { role: "assistant", content: fullContent, timestamp: new Date() }
        );

        // 上限を超えた古いメッセージを削除
        if (conversation.messages.length > MAX_HISTORY_MESSAGES) {
          conversation.messages = conversation.messages.slice(-MAX_HISTORY_MESSAGES);
        }

        await conversation.save();

        controller.close();
      } catch (err) {
        controller.error(err);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
