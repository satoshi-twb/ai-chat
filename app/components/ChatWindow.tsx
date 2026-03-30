"use client";

import { useEffect, useRef, useCallback } from "react";
import MessageBubble from "./MessageBubble";

export interface Message {
  role: "user" | "assistant";
  content: string;
  imageUrl?: string; // 添付画像の表示用 data URL
}

interface Props {
  messages: Message[];
  isStreaming?: boolean;
}

const SCROLL_THRESHOLD = 100;

export default function ChatWindow({ messages, isStreaming = false }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);

  const checkNearBottom = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= SCROLL_THRESHOLD;
  }, []);

  useEffect(() => {
    if (isNearBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isStreaming]);

  return (
    <div
      ref={containerRef}
      onScroll={checkNearBottom}
      className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1"
    >
      {messages.length === 0 && !isStreaming ? (
        <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-2">
          <p className="text-lg">👋 会話を始めましょう</p>
          <p className="text-sm">下の入力欄にメッセージを入力してください</p>
        </div>
      ) : (
        <>
          {messages.map((msg, index) => (
            <MessageBubble key={index} role={msg.role} content={msg.content} imageUrl={msg.imageUrl} />
          ))}
          {isStreaming && (
            <div className="flex justify-start mb-4" data-testid="typing-indicator">
              <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-bold mr-2 shrink-0 mt-1">
                AI
              </div>
              <div className="bg-gray-100 rounded-2xl rounded-bl-sm px-4 py-3">
                <div className="flex gap-1 items-center h-5">
                  <span
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0ms" }}
                  />
                  <span
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <span
                    className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
