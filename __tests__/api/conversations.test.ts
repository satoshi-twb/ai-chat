import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// --- モック定義 ---
vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/models/Conversation", () => {
  const MockConversation = {
    findOne: vi.fn(),
    deleteOne: vi.fn(),
  };
  return { default: MockConversation };
});

// --- インポート ---
import { connectToDatabase } from "@/lib/mongodb";
import Conversation from "@/models/Conversation";
import { GET, DELETE } from "../../app/api/conversations/route";

// テストで使用する有効な UUID v4
const VALID_SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const VALID_SESSION_ID_NONE = "00000000-0000-4000-a000-000000000000";

function makeGetRequest(sessionId?: string): NextRequest {
  const url = sessionId
    ? `http://localhost/api/conversations?sessionId=${sessionId}`
    : "http://localhost/api/conversations";
  return new NextRequest(url, { method: "GET" });
}

function makeDeleteRequest(sessionId?: string): NextRequest {
  const url = sessionId
    ? `http://localhost/api/conversations?sessionId=${sessionId}`
    : "http://localhost/api/conversations";
  return new NextRequest(url, { method: "DELETE" });
}

const mockConversation = {
  sessionId: VALID_SESSION_ID,
  messages: [
    { role: "user", content: "こんにちは", timestamp: new Date() },
    { role: "assistant", content: "こんにちは！", timestamp: new Date() },
  ],
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("GET /api/conversations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sessionId が未指定の場合、400 を返す", async () => {
    const req = makeGetRequest();
    const res = await GET(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("sessionId が UUID v4 形式でない場合、400 を返す", async () => {
    const req = makeGetRequest("session-001");
    const res = await GET(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("存在する sessionId の会話履歴を返す", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(mockConversation);

    const req = makeGetRequest(VALID_SESSION_ID);
    const res = await GET(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.sessionId).toBe(VALID_SESSION_ID);
    expect(json.messages).toHaveLength(2);
    expect(Conversation.findOne).toHaveBeenCalledWith({ sessionId: VALID_SESSION_ID });
  });

  it("存在しない sessionId の場合、404 を返す", async () => {
    vi.mocked(Conversation.findOne).mockResolvedValueOnce(null);

    const req = makeGetRequest(VALID_SESSION_ID_NONE);
    const res = await GET(req);

    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("DB エラーの場合、500 を返す", async () => {
    vi.mocked(connectToDatabase).mockRejectedValueOnce(new Error("DB エラー"));

    const req = makeGetRequest(VALID_SESSION_ID);
    const res = await GET(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("findOne エラーの場合、500 を返す", async () => {
    vi.mocked(Conversation.findOne).mockRejectedValueOnce(new Error("クエリエラー"));

    const req = makeGetRequest(VALID_SESSION_ID);
    const res = await GET(req);

    expect(res.status).toBe(500);
  });
});

describe("DELETE /api/conversations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sessionId が未指定の場合、400 を返す", async () => {
    const req = makeDeleteRequest();
    const res = await DELETE(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("sessionId が UUID v4 形式でない場合、400 を返す", async () => {
    const req = makeDeleteRequest("not-a-uuid");
    const res = await DELETE(req);

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/sessionId/);
  });

  it("存在する sessionId を削除して success: true を返す", async () => {
    vi.mocked(Conversation.deleteOne).mockResolvedValueOnce({
      deletedCount: 1,
      acknowledged: true,
    });

    const req = makeDeleteRequest(VALID_SESSION_ID);
    const res = await DELETE(req);

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(Conversation.deleteOne).toHaveBeenCalledWith({ sessionId: VALID_SESSION_ID });
  });

  it("存在しない sessionId の場合、404 を返す", async () => {
    vi.mocked(Conversation.deleteOne).mockResolvedValueOnce({
      deletedCount: 0,
      acknowledged: true,
    });

    const req = makeDeleteRequest(VALID_SESSION_ID_NONE);
    const res = await DELETE(req);

    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("DB エラーの場合、500 を返す", async () => {
    vi.mocked(connectToDatabase).mockRejectedValueOnce(new Error("DB エラー"));

    const req = makeDeleteRequest(VALID_SESSION_ID);
    const res = await DELETE(req);

    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error).toBeDefined();
  });

  it("deleteOne エラーの場合、500 を返す", async () => {
    vi.mocked(Conversation.deleteOne).mockRejectedValueOnce(new Error("削除エラー"));

    const req = makeDeleteRequest(VALID_SESSION_ID);
    const res = await DELETE(req);

    expect(res.status).toBe(500);
  });
});
