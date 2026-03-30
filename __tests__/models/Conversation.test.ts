import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Mongoose モデルを直接テストする。
 * 実際のDB接続は不要なため mongoose-in-memory や validate() で検証する。
 */

// mongoose 本体は実際に使用し、connect だけモック
vi.mock("mongoose", async (importOriginal) => {
  const actual = await importOriginal<typeof import("mongoose")>();
  return {
    ...actual,
    default: {
      ...actual.default,
      connect: vi.fn().mockResolvedValue({}),
    },
  };
});

describe("Conversation モデル", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("正しいフィールドでバリデーションが通る", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const doc = new Conversation({
      sessionId: "test-session-001",
      messages: [
        { role: "user", content: "こんにちは", timestamp: new Date() },
        { role: "assistant", content: "こんにちは！", timestamp: new Date() },
      ],
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.sessionId).toBe("test-session-001");
    expect(doc.messages).toHaveLength(2);
    expect(doc.messages[0].role).toBe("user");
    expect(doc.messages[1].role).toBe("assistant");
  });

  it("sessionId が欠損している場合、バリデーションエラーになる", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const doc = new Conversation({ messages: [] });

    await expect(doc.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({
        sessionId: expect.anything(),
      }),
    });
  });

  it("role に不正な値を設定するとバリデーションエラーになる", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const doc = new Conversation({
      sessionId: "test-session-002",
      messages: [{ role: "system", content: "不正なロール", timestamp: new Date() }],
    });

    await expect(doc.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({
        "messages.0.role": expect.anything(),
      }),
    });
  });

  it("message の content が欠損している場合、バリデーションエラーになる", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const doc = new Conversation({
      sessionId: "test-session-003",
      messages: [{ role: "user", timestamp: new Date() }],
    });

    await expect(doc.validate()).rejects.toMatchObject({
      errors: expect.objectContaining({
        "messages.0.content": expect.anything(),
      }),
    });
  });

  it("messages は省略可能でデフォルト空配列になる", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const doc = new Conversation({ sessionId: "test-session-004" });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.messages).toEqual([]);
  });

  it("timestamp は未指定でも自動設定される", async () => {
    const { default: Conversation } = await import("../../models/Conversation");

    const before = new Date();
    const doc = new Conversation({
      sessionId: "test-session-005",
      messages: [{ role: "user", content: "テスト" }],
    });

    await expect(doc.validate()).resolves.toBeUndefined();
    expect(doc.messages[0].timestamp).toBeInstanceOf(Date);
    expect(doc.messages[0].timestamp.getTime()).toBeGreaterThanOrEqual(
      before.getTime()
    );
  });
});
