import { describe, it, expect, vi, beforeEach } from "vitest";

// --- モック定義 ---
vi.mock("@/lib/mongodb", () => ({
  connectToDatabase: vi.fn().mockResolvedValue({}),
}));

// logError は console.error を呼ぶが、テスト出力を汚さないためモック
vi.mock("@/lib/logger", () => ({
  logError: vi.fn(),
}));

// --- インポート ---
import { connectToDatabase } from "@/lib/mongodb";
import { GET } from "../../app/api/health/route";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(connectToDatabase).mockResolvedValue({} as never);
  });

  it("DB 接続成功時に 200 と { status: 'ok' } を返す", async () => {
    const res = await GET();

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(typeof json.timestamp).toBe("string");
  });

  it("timestamp が ISO 8601 形式である", async () => {
    const res = await GET();
    const json = await res.json();

    expect(() => new Date(json.timestamp)).not.toThrow();
    expect(new Date(json.timestamp).toISOString()).toBe(json.timestamp);
  });

  it("DB 接続失敗時に 503 と { status: 'error' } を返す", async () => {
    vi.mocked(connectToDatabase).mockRejectedValueOnce(
      new Error("接続タイムアウト")
    );

    const res = await GET();

    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.status).toBe("error");
    expect(json.message).toBeDefined();
  });
});
