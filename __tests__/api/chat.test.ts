import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// --- モック定義 ---
vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/anthropic", () => ({
  createChatStream: vi.fn(),
  getSystemPrompt: vi.fn().mockReturnValue("テストプロンプト"),
}));

vi.mock("@/lib/rateLimit", () => ({
  checkRateLimit: vi.fn().mockReturnValue({ allowed: true, remaining: 19, retryAfterMs: 0 }),
}));

const mockSave = vi.fn().mockResolvedValue({});

vi.mock("@/models/Conversation", () => {
  const MockConversation = Object.assign(
    vi.fn().mockImplementation(({ sessionId }: { sessionId: string }) => ({
      sessionId,
      messages: [],
      save: mockSave,
    })),
    { findOne: vi.fn() }
  );
  return { default: MockConversation };
});

// --- インポート (vi.mock ホイスト後に解決される) ---
import { connectToDatabase } from "@/lib/mongodb";
import { createChatStream } from "@/lib/anthropic";
import { checkRateLimit } from "@/lib/rateLimit";
import Conversation from "@/models/Conversation";
import { POST } from "../../app/api/chat/route";

// テストで使用する有効な UUID v4
const VALID_SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const VALID_SESSION_ID_2 = "a1b2c3d4-e5f6-4a78-8012-b3c4d5e6f789";

// ストリームを文字列として読み取るヘルパー
async function readStream(body: ReadableStream<Uint8Array>): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let result = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    result += decoder.decode(value, { stream: true });
  }
  return result;
}

// テスト用ストリームイベント生成
async function* makeTextStream(chunks: string[]) {
  for (const text of chunks) {
    yield { type: "content_block_delta", delta: { type: "text_delta", text } };
  }
  yield { type: "message_stop" };
}

// 途中でエラーを throw するストリーム
async function* makeErrorMidStream(chunks: string[], errorMsg: string) {
  for (const text of chunks) {
    yield { type: "content_block_delta", delta: { type: "text_delta", text } };
  }
  throw new Error(errorMsg);
}

function makePostRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSave.mockResolvedValue({});
    vi.mocked(checkRateLimit).mockReturnValue({ allowed: true, remaining: 19, retryAfterMs: 0 });
  });

  // --- バリデーション ---

  it("sessionId が未指定の場合、400 を返す", async () => {
    const req = makePostRequest({ message: "こんにちは" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("sessionId が UUID v4 形式でない場合、400 を返す", async () => {
    const req = makePostRequest({ sessionId: "session-001", message: "こんにちは" });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("message も image も未指定の場合、400 を返す", async () => {
    const req = makePostRequest({ sessionId: VALID_SESSION_ID });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/message|image/);
  });

  it("message が 8000 文字超の場合、400 を返す", async () => {
    const longMessage = "あ".repeat(8001);
    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: longMessage });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/8000/);
  });

  it("message がちょうど 8000 文字の場合は許可される", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["OK"]));

    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      message: "a".repeat(8000),
    });
    const res = await POST(req);
    await readStream(res.body as ReadableStream<Uint8Array>);

    expect(res.status).toBe(200);
  });

  it("不正な JSON ボディの場合、400 を返す", async () => {
    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ invalid json",
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  // --- レート制限 ---

  it("レート制限超過の場合、429 を返す", async () => {
    vi.mocked(checkRateLimit).mockReturnValueOnce({
      allowed: false,
      remaining: 0,
      retryAfterMs: 30_000,
    });

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "こんにちは" });
    const res = await POST(req);

    expect(res.status).toBe(429);
    const json = await res.json();
    expect(json.error).toBeDefined();
    expect(res.headers.get("Retry-After")).toBe("30");
  });

  // --- サーバーエラー ---

  it("DB 接続エラーの場合、500 を返す", async () => {
    vi.mocked(connectToDatabase).mockRejectedValueOnce(
      new Error("接続タイムアウト")
    );
    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "こんにちは" });
    const res = await POST(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("Anthropic API エラーの場合、500 を返す", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockRejectedValueOnce(
      new Error("Anthropic 認証エラー")
    );

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "こんにちは" });
    const res = await POST(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toContain("AI");
  });

  // --- 正常系 ---

  it("正常時: ストリーミングレスポンスのテキストを返す", async () => {
    const mockMessages = [
      { role: "user", content: "前の質問", timestamp: new Date() },
      { role: "assistant", content: "前の回答", timestamp: new Date() },
    ];
    vi.mocked(Conversation.findOne).mockResolvedValueOnce({
      sessionId: VALID_SESSION_ID,
      messages: mockMessages,
      save: mockSave,
    } as unknown as ReturnType<typeof Conversation.findOne>);

    vi.mocked(createChatStream).mockResolvedValueOnce(
      makeTextStream(["こんにちは", "！", "お元気ですか？"])
    );

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "はじめまして" });
    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/plain");

    const text = await readStream(res.body as ReadableStream<Uint8Array>);
    expect(text).toBe("こんにちは！お元気ですか？");
  });

  it("正常時: ストリーム完了後に MongoDB へ会話を保存する", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(
      makeTextStream(["テスト回答"])
    );

    const req = makePostRequest({ sessionId: VALID_SESSION_ID_2, message: "はじめまして" });
    const res = await POST(req);

    await readStream(res.body as ReadableStream<Uint8Array>);

    expect(mockSave).toHaveBeenCalledTimes(1);
  });

  it("会話履歴が MAX_HISTORY_MESSAGES を超えた場合、古いメッセージを削除する", async () => {
    // 99件の既存メッセージ + 新規2件 = 101件 → 100件にトリム
    const existingMessages = Array.from({ length: 99 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `message ${i}`,
      timestamp: new Date(),
    }));
    const mockConv = {
      sessionId: VALID_SESSION_ID,
      messages: [...existingMessages],
      save: mockSave,
    };

    vi.mocked(Conversation.findOne).mockResolvedValueOnce(
      mockConv as unknown as ReturnType<typeof Conversation.findOne>
    );
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["応答"]));

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "新しいメッセージ" });
    const res = await POST(req);
    await readStream(res.body as ReadableStream<Uint8Array>);

    expect(mockConv.messages.length).toBe(100);
    // 古いメッセージが削除され、最新のものが末尾にある
    expect(mockConv.messages[mockConv.messages.length - 1].role).toBe("assistant");
    expect(mockConv.messages[mockConv.messages.length - 1].content).toBe("応答");
  });

  it("会話履歴が上限以内の場合はすべて保持される", async () => {
    const existingMessages = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `message ${i}`,
      timestamp: new Date(),
    }));
    const mockConv = {
      sessionId: VALID_SESSION_ID,
      messages: [...existingMessages],
      save: mockSave,
    };

    vi.mocked(Conversation.findOne).mockResolvedValueOnce(
      mockConv as unknown as ReturnType<typeof Conversation.findOne>
    );
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["応答"]));

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "質問" });
    const res = await POST(req);
    await readStream(res.body as ReadableStream<Uint8Array>);

    expect(mockConv.messages.length).toBe(12); // 10 + 2
  });

  it("正常時: Anthropic に履歴を含むメッセージを渡す", async () => {
    const existingMessages = [
      { role: "user", content: "過去の質問", timestamp: new Date() },
      { role: "assistant", content: "過去の回答", timestamp: new Date() },
    ];
    vi.mocked(Conversation.findOne).mockResolvedValueOnce({
      sessionId: VALID_SESSION_ID,
      messages: existingMessages,
      save: mockSave,
    } as unknown as ReturnType<typeof Conversation.findOne>);

    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["OK"]));

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "新しい質問" });
    await POST(req).then((r) => readStream(r.body as ReadableStream<Uint8Array>));

    expect(createChatStream).toHaveBeenCalledWith(
      [
        { role: "user", content: "過去の質問" },
        { role: "assistant", content: "過去の回答" },
        { role: "user", content: "新しい質問" },
      ],
      "テストプロンプト"
    );
  });

  it("ストリーム途中でエラーが発生した場合、ReadableStream がエラーで終了する", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(
      makeErrorMidStream(["部分的な", "レスポンス"], "ストリーム中エラー")
    );

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "質問" });
    const res = await POST(req);

    // ヘッダーは送信済みなので 200 が返る
    expect(res.status).toBe(200);

    // ストリームを読み取ると途中でエラーが発生する
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let partialText = "";

    await expect(async () => {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        partialText += decoder.decode(value, { stream: true });
      }
    }).rejects.toThrow();

    // エラー前に受信できた部分テキストは取得できている
    expect(partialText).toContain("部分的な");
  });

  it("ストリーム途中エラー後は MongoDB に保存されない", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(
      makeErrorMidStream(["部分"], "エラー")
    );

    const req = makePostRequest({ sessionId: VALID_SESSION_ID, message: "質問" });
    const res = await POST(req);

    // ストリームを読み切る (エラーで終了するまで)
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    try {
      while (true) {
        const { done } = await reader.read();
        if (done) break;
      }
    } catch {
      // expected error
    }

    // エラーが発生したため save は呼ばれない
    expect(mockSave).not.toHaveBeenCalled();
  });

  // --- マルチモーダル ---

  it("画像とテキストを含むリクエストが正常にストリーミングレスポンスを返す", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["画像の説明"]));

    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      message: "この画像は？",
      image: { data: "abc123", mimeType: "image/jpeg" },
    });
    const res = await POST(req);

    expect(res.status).toBe(200);
    const text = await readStream(res.body as ReadableStream<Uint8Array>);
    expect(text).toBe("画像の説明");
  });

  it("画像のみ（テキストなし）のリクエストが正常に処理される", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["画像の内容"]));

    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      image: { data: "base64data", mimeType: "image/png" },
    });
    const res = await POST(req);

    expect(res.status).toBe(200);
    const text = await readStream(res.body as ReadableStream<Uint8Array>);
    expect(text).toBe("画像の内容");
  });

  it("画像を含む場合、Anthropic API にマルチモーダル形式で渡される", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);
    vi.mocked(createChatStream).mockResolvedValueOnce(makeTextStream(["OK"]));

    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      message: "説明して",
      image: { data: "imgdata", mimeType: "image/jpeg" },
    });
    await POST(req).then((r) => readStream(r.body as ReadableStream<Uint8Array>));

    expect(createChatStream).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          role: "user",
          content: expect.arrayContaining([
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "imgdata" } },
            { type: "text", text: "説明して" },
          ]),
        }),
      ]),
      expect.any(String)
    );
  });

  it("対応外の画像 MIME タイプの場合、400 を返す", async () => {
    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      message: "テスト",
      image: { data: "abc", mimeType: "image/bmp" },
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("サイズ上限を超える画像の場合、400 を返す", async () => {
    // 5MB 超の base64 文字列を生成 (5 * 1024 * 1024 / 0.75 ≈ 6990507 文字)
    const oversizedData = "a".repeat(7_000_000);
    const req = makePostRequest({
      sessionId: VALID_SESSION_ID,
      message: "テスト",
      image: { data: oversizedData, mimeType: "image/jpeg" },
    });
    const res = await POST(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/5MB/);
  });
});
