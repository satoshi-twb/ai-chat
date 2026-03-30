import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "../app/page";

// react-markdown は ESM のため jsdom 環境でモック
vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => <span>{children}</span>,
}));
vi.mock("rehype-highlight", () => ({ default: () => undefined }));

// scrollIntoView は jsdom 未実装のためモック
Element.prototype.scrollIntoView = vi.fn();

// fetch をグローバルにモック
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// localStorage をモック (jsdom 26 では .clear() が存在しないため)
let localStore: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => localStore[key] ?? null,
  setItem: (key: string, value: string) => { localStore[key] = value; },
  removeItem: (key: string) => { delete localStore[key]; },
  clear: () => { localStore = {}; },
  get length() { return Object.keys(localStore).length; },
  key: (i: number) => Object.keys(localStore)[i] ?? null,
};
vi.stubGlobal("localStorage", mockLocalStorage);

// --- ヘルパー ---

function makeJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeStreamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

const EXISTING_SESSION_ID = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("Home ページ", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStore = {}; // localStorage をリセット
    // デフォルト: 初期 GET は 404 (履歴なし)
    mockFetch.mockResolvedValue(makeJsonResponse({ error: "not found" }, 404));
  });

  // -----------------------------------------------------------------------
  // セッション ID 管理
  // -----------------------------------------------------------------------
  describe("セッション ID の管理", () => {
    it("localStorage に session ID がない場合、UUID v4 を新規生成して保存する", async () => {
      render(<Home />);
      await waitFor(() => {
        const stored = localStorage.getItem("chat_session_id");
        expect(stored).toMatch(UUID_PATTERN);
      });
    });

    it("localStorage に既存の session ID がある場合、それを再利用して GET を呼ぶ", async () => {
      localStorage.setItem("chat_session_id", EXISTING_SESSION_ID);
      render(<Home />);
      await waitFor(() => {
        expect(mockFetch.mock.calls[0][0]).toContain(EXISTING_SESSION_ID);
      });
    });
  });

  // -----------------------------------------------------------------------
  // 初期ロード
  // -----------------------------------------------------------------------
  describe("初期ロード", () => {
    it("既存の会話履歴をロードしてメッセージとして表示する", async () => {
      mockFetch.mockResolvedValueOnce(
        makeJsonResponse({
          sessionId: EXISTING_SESSION_ID,
          messages: [
            { role: "user", content: "こんにちは" },
            { role: "assistant", content: "はじめまして！" },
          ],
        })
      );
      render(<Home />);
      await waitFor(() => {
        expect(screen.getByText("こんにちは")).toBeInTheDocument();
        expect(screen.getByText("はじめまして！")).toBeInTheDocument();
      });
    });

    it("会話履歴がない場合 (404)、空の状態を表示する", async () => {
      render(<Home />);
      await waitFor(() => {
        expect(screen.getByText(/会話を始めましょう/)).toBeInTheDocument();
      });
    });

    it("履歴ロードに失敗した場合、エラートーストを表示する", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));
      render(<Home />);
      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/会話履歴の読み込みに失敗/)).toBeInTheDocument();
      });
    });
  });

  // -----------------------------------------------------------------------
  // メッセージ送信・ストリーミング
  // -----------------------------------------------------------------------
  describe("メッセージ送信・ストリーミング", () => {
    it("メッセージを送信すると POST が呼ばれ、ストリームがメッセージとして表示される", async () => {
      localStorage.setItem("chat_session_id", EXISTING_SESSION_ID);
      mockFetch
        .mockResolvedValueOnce(makeJsonResponse({ error: "not found" }, 404))
        .mockResolvedValueOnce(makeStreamResponse(["こんに", "ちは！"]));

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

      const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
      await user.type(textarea, "テスト");
      await user.keyboard("{Enter}");

      await waitFor(() => {
        expect(screen.getByText("テスト")).toBeInTheDocument();
        expect(screen.getByText("こんにちは！")).toBeInTheDocument();
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "/api/chat",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ sessionId: EXISTING_SESSION_ID, message: "テスト" }),
        })
      );
    });

    it("API エラー時にエラートーストを表示する", async () => {
      mockFetch
        .mockResolvedValueOnce(makeJsonResponse({ error: "not found" }, 404))
        .mockResolvedValueOnce(makeJsonResponse({ error: "Server error" }, 500));

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

      const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
      await user.type(textarea, "テスト");
      await user.keyboard("{Enter}");

      await waitFor(() => {
        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/送信に失敗/)).toBeInTheDocument();
      });
    });

    it("ストリーミング中は「停止」ボタンが表示され、入力が無効化される", async () => {
      // AbortSignal を監視する pending fetch
      mockFetch
        .mockResolvedValueOnce(makeJsonResponse({ error: "not found" }, 404))
        .mockImplementationOnce(
          (_url: string, options?: RequestInit) =>
            new Promise<Response>((_, reject) => {
              options?.signal?.addEventListener("abort", () => {
                reject(new DOMException("Aborted", "AbortError"));
              });
            })
        );

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

      const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
      await user.type(textarea, "テスト");
      await user.keyboard("{Enter}");

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /停止/ })).toBeInTheDocument();
        expect(textarea).toBeDisabled();
      });

      // クリーンアップ: 停止してストリームを終了させる
      await user.click(screen.getByRole("button", { name: /停止/ }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: /新しい会話/ })).toBeInTheDocument()
      );
    });

    it("「停止」ボタンをクリックするとストリーミングが中断され通常状態に戻る", async () => {
      mockFetch
        .mockResolvedValueOnce(makeJsonResponse({ error: "not found" }, 404))
        .mockImplementationOnce(
          (_url: string, options?: RequestInit) =>
            new Promise<Response>((_, reject) => {
              options?.signal?.addEventListener("abort", () => {
                reject(new DOMException("Aborted", "AbortError"));
              });
            })
        );

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

      const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
      await user.type(textarea, "テスト");
      await user.keyboard("{Enter}");

      await waitFor(() => screen.getByRole("button", { name: /停止/ }));
      await user.click(screen.getByRole("button", { name: /停止/ }));

      await waitFor(() => {
        // 停止後は「新しい会話」ボタンが表示される
        expect(screen.getByRole("button", { name: /新しい会話/ })).toBeInTheDocument();
        // 入力が再び有効化される
        expect(textarea).not.toBeDisabled();
      });

      // 停止は意図的なキャンセルなのでエラートーストは表示されない
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  // -----------------------------------------------------------------------
  // 「新しい会話」ボタン
  // -----------------------------------------------------------------------
  describe("「新しい会話」ボタン", () => {
    it("クリックすると会話履歴がクリアされ新しいセッションが始まる", async () => {
      localStorage.setItem("chat_session_id", EXISTING_SESSION_ID);
      mockFetch
        .mockResolvedValueOnce(
          makeJsonResponse({
            sessionId: EXISTING_SESSION_ID,
            messages: [{ role: "user", content: "こんにちは" }],
          })
        )
        .mockResolvedValueOnce(makeJsonResponse({ success: true })); // DELETE

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(screen.getByText("こんにちは")).toBeInTheDocument());

      await user.click(screen.getByRole("button", { name: /新しい会話/ }));

      await waitFor(() => {
        expect(screen.queryByText("こんにちは")).not.toBeInTheDocument();
        expect(screen.getByText(/会話を始めましょう/)).toBeInTheDocument();
      });

      // 新しい sessionId が localStorage に保存される
      const newId = localStorage.getItem("chat_session_id");
      expect(newId).toMatch(UUID_PATTERN);
      expect(newId).not.toBe(EXISTING_SESSION_ID);
    });

    it("DELETE API が失敗してもローカルセッションはリセットされ、エラートーストが表示される", async () => {
      localStorage.setItem("chat_session_id", EXISTING_SESSION_ID);
      mockFetch
        .mockResolvedValueOnce(makeJsonResponse({ error: "not found" }, 404))
        .mockRejectedValueOnce(new Error("Network error")); // DELETE 失敗

      const user = userEvent.setup();
      render(<Home />);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

      await user.click(screen.getByRole("button", { name: /新しい会話/ }));

      await waitFor(() => {
        // セッション ID はリセットされている
        const newId = localStorage.getItem("chat_session_id");
        expect(newId).not.toBe(EXISTING_SESSION_ID);
        // エラートーストが表示される
        expect(screen.getByRole("alert")).toBeInTheDocument();
      });
    });
  });
});

