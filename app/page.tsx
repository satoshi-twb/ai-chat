"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import ChatInput from "./components/ChatInput";
import ChatWindow from "./components/ChatWindow";
import Toast from "./components/Toast";
import type { Message } from "./components/ChatWindow";
import type { ImageAttachment } from "./components/ChatInput";

function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "";
  const existing = localStorage.getItem("chat_session_id");
  if (existing) return existing;
  const newId = crypto.randomUUID();
  localStorage.setItem("chat_session_id", newId);
  return newId;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const sessionIdRef = useRef<string>("");
  const abortControllerRef = useRef<AbortController | null>(null);

  const showError = (msg: string) => setErrorToast(msg);

  // useCallback でメモ化し、Toast の自動タイマーが毎レンダーでリセットされないようにする
  const handleCloseToast = useCallback(() => setErrorToast(null), []);

  // セッション初期化 & 既存履歴のロード
  useEffect(() => {
    const sessionId = getOrCreateSessionId();
    sessionIdRef.current = sessionId;

    fetch(`/api/conversations?sessionId=${encodeURIComponent(sessionId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { messages?: { role: "user" | "assistant"; content: string }[] } | null) => {
        if (data?.messages && data.messages.length > 0) {
          setMessages(
            data.messages.map((m) => ({ role: m.role, content: m.content }))
          );
        }
      })
      .catch(() => {
        showError("会話履歴の読み込みに失敗しました。ネットワークを確認してください。");
      });

    // アンマウント時に進行中のストリームをキャンセル
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleSend = async (text: string, image?: ImageAttachment) => {
    if (isStreaming) return;

    // 前のリクエストが残っていればキャンセル
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text, imageUrl: image?.previewUrl },
    ]);
    setIsStreaming(true);
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sessionIdRef.current,
          message: text,
          ...(image && { image: { data: image.data, mimeType: image.mimeType } }),
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`API エラー: ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          setMessages((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            updated[updated.length - 1] = { ...last, content: last.content + chunk };
            return updated;
          });
        }
      } finally {
        reader.cancel();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        // ユーザーによる意図的な停止 - 空の応答メッセージは除去
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === "assistant" && last.content === "") {
            return prev.slice(0, -1);
          }
          return prev;
        });
        return;
      }
      console.error("送信エラー:", err);
      showError("メッセージの送信に失敗しました。もう一度お試しください。");
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "エラーが発生しました。もう一度お試しください。",
        };
        return updated;
      });
    } finally {
      setIsStreaming(false);
    }
  };

  // ストリーミングを中断する
  const handleStop = () => {
    abortControllerRef.current?.abort();
  };

  const handleReset = async () => {
    if (isStreaming) return;

    try {
      await fetch(
        `/api/conversations?sessionId=${encodeURIComponent(sessionIdRef.current)}`,
        { method: "DELETE" }
      );
    } catch {
      showError("会話のリセットに失敗しました。");
    }

    const newId = crypto.randomUUID();
    localStorage.setItem("chat_session_id", newId);
    sessionIdRef.current = newId;
    setMessages([]);
  };

  return (
    <main className="flex flex-col h-screen bg-white">
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-gray-200 bg-white shadow-sm shrink-0">
        <h1 className="text-base sm:text-lg font-semibold text-gray-800 truncate">
          {process.env.NEXT_PUBLIC_APP_NAME ?? "AI Chat"}
        </h1>
        {isStreaming ? (
          <button
            onClick={handleStop}
            className="ml-3 shrink-0 text-sm px-3 py-1.5 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 transition-colors"
          >
            停止
          </button>
        ) : (
          <button
            onClick={handleReset}
            className="ml-3 shrink-0 text-sm px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50 transition-colors"
          >
            新しい会話
          </button>
        )}
      </header>

      <ChatWindow messages={messages} isStreaming={isStreaming} />

      <ChatInput onSend={handleSend} disabled={isStreaming} />

      {errorToast && (
        <Toast message={errorToast} onClose={handleCloseToast} />
      )}
    </main>
  );
}
