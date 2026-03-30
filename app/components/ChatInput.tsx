"use client";

import { useState, useRef, KeyboardEvent } from "react";
import {
  MAX_MESSAGE_LENGTH,
  MAX_IMAGE_SIZE_BYTES,
  ALLOWED_IMAGE_TYPES,
  isAllowedImageType,
} from "@/lib/validation";

export interface ImageAttachment {
  data: string;      // base64 (data URL prefix 除く)
  mimeType: string;
  previewUrl: string; // 表示用 data URL
}

interface Props {
  onSend: (message: string, image?: ImageAttachment) => void;
  disabled?: boolean;
}

export default function ChatInput({ onSend, disabled = false }: Props) {
  const [value, setValue] = useState("");
  const [image, setImage] = useState<ImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isOverLimit = value.length > MAX_MESSAGE_LENGTH;
  const canSend = (value.trim() !== "" || image !== null) && !disabled && !isOverLimit;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImageError(null);

    if (!isAllowedImageType(file.type)) {
      setImageError("JPEG / PNG / GIF / WebP のみ対応しています。");
      e.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setImageError(`画像は ${MAX_IMAGE_SIZE_BYTES / 1024 / 1024}MB 以下にしてください。`);
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      const base64Data = dataUrl.split(",")[1];
      setImage({ data: base64Data, mimeType: file.type, previewUrl: dataUrl });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = () => {
    if (!canSend) return;
    onSend(value.trim(), image ?? undefined);
    setValue("");
    setImage(null);
    setImageError(null);
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const counterColor = isOverLimit
    ? "text-red-500"
    : value.length > MAX_MESSAGE_LENGTH * 0.8
      ? "text-amber-500"
      : "text-gray-400";

  return (
    <div className="flex flex-col gap-2 p-3 sm:p-4 border-t border-gray-200 bg-white">
      {/* 画像プレビュー */}
      {image && (
        <div className="relative inline-block self-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.previewUrl}
            alt="添付画像"
            className="h-20 w-20 object-cover rounded-lg border border-gray-200"
          />
          <button
            type="button"
            onClick={() => setImage(null)}
            className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-gray-600 text-white text-xs flex items-center justify-center hover:bg-gray-800 transition-colors"
            aria-label="画像を削除"
          >
            ×
          </button>
        </div>
      )}
      {/* 画像バリデーションエラー */}
      {imageError && (
        <p className="text-xs text-red-500" role="alert">{imageError}</p>
      )}
      <div className="flex gap-2">
        {/* 画像添付ボタン */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled}
          className="self-end p-2.5 rounded-lg border border-gray-300 text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="画像を添付"
          title={`対応形式: JPEG / PNG / GIF / WebP（最大 ${MAX_IMAGE_SIZE_BYTES / 1024 / 1024}MB）`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
          </svg>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ALLOWED_IMAGE_TYPES.join(",")}
          className="hidden"
          onChange={handleFileChange}
          aria-label="画像ファイルを選択"
        />
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            placeholder="メッセージを入力… (Enter で送信、Shift+Enter で改行)"
            rows={2}
            className={`w-full resize-none rounded-lg border p-3 text-sm focus:outline-none focus:ring-2 disabled:opacity-50 disabled:cursor-not-allowed ${
              isOverLimit
                ? "border-red-500 focus:ring-red-500"
                : "border-gray-300 focus:ring-blue-500"
            }`}
            aria-label="メッセージ入力"
          />
          {value.length > 0 && (
            <span
              className={`absolute bottom-2 right-2 text-xs pointer-events-none ${counterColor}`}
              aria-live="polite"
            >
              {value.length.toLocaleString()} / {MAX_MESSAGE_LENGTH.toLocaleString()}
            </span>
          )}
        </div>
        <button
          onClick={handleSend}
          disabled={!canSend}
          className="self-end px-5 py-2.5 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="送信"
        >
          送信
        </button>
      </div>
    </div>
  );
}
