import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@anthropic-ai/sdk", () => {
  return {
    default: vi.fn().mockImplementation(() => ({
      messages: { create: vi.fn() },
    })),
  };
});

describe("lib/anthropic", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    vi.restoreAllMocks();
  });

  it("ANTHROPIC_API_KEY が未設定の場合、モジュールロード時にエラーをスローする", async () => {
    delete process.env.ANTHROPIC_API_KEY;

    await expect(import("../../lib/anthropic")).rejects.toThrow(
      "環境変数 ANTHROPIC_API_KEY が設定されていません。"
    );
  });

  it("ANTHROPIC_API_KEY が設定されていれば anthropic クライアントが生成される", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";

    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const { anthropic } = await import("../../lib/anthropic");

    expect(Anthropic).toHaveBeenCalledWith({ apiKey: "sk-ant-test-key" });
    expect(anthropic).toBeDefined();
  });

  it("SYSTEM_PROMPT が未設定の場合、デフォルトプロンプトを返す", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";
    delete process.env.SYSTEM_PROMPT;

    const { getSystemPrompt } = await import("../../lib/anthropic");
    const prompt = getSystemPrompt();

    expect(prompt).toBe(
      "あなたは親切で正確なAIアシスタントです。日本語で丁寧に回答してください。"
    );
  });

  it("SYSTEM_PROMPT が設定されている場合、その値を返す", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";
    process.env.SYSTEM_PROMPT = "カスタムプロンプト";

    const { getSystemPrompt } = await import("../../lib/anthropic");
    const prompt = getSystemPrompt();

    expect(prompt).toBe("カスタムプロンプト");
  });

  it("MODEL 定数が claude-sonnet-4-6 である", async () => {
    process.env.ANTHROPIC_API_KEY = "sk-ant-test-key";

    const { MODEL } = await import("../../lib/anthropic");

    expect(MODEL).toBe("claude-sonnet-4-6");
  });
});
