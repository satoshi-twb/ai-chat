import Anthropic from "@anthropic-ai/sdk";

const DEFAULT_SYSTEM_PROMPT =
  "あなたは親切で正確なAIアシスタントです。日本語で丁寧に回答してください。";

export const MODEL = "claude-sonnet-4-6" as const;

if (!process.env.ANTHROPIC_API_KEY) {
  throw new Error("環境変数 ANTHROPIC_API_KEY が設定されていません。");
}

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

export function getSystemPrompt(): string {
  return process.env.SYSTEM_PROMPT ?? DEFAULT_SYSTEM_PROMPT;
}

export type ImageMediaType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: ImageMediaType; data: string } };

export interface ChatMessage {
  role: "user" | "assistant";
  content: string | ContentBlock[];
}

export interface StreamEvent {
  type: string;
  delta?: { type: string; text?: string };
}

/**
 * Anthropic ストリーミング API を呼び出す。
 * 接続エラーは呼び出し元で catch して 500 を返すこと。
 */
export async function createChatStream(
  messages: ChatMessage[],
  system: string
): Promise<AsyncIterable<StreamEvent>> {
  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 4096,
    stream: true,
    system,
    messages: messages as Parameters<typeof anthropic.messages.create>[0]["messages"],
  });
  return response as AsyncIterable<StreamEvent>;
}
