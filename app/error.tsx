"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center h-screen gap-4 text-center px-4">
      <h2 className="text-xl font-semibold text-gray-800">
        予期しないエラーが発生しました
      </h2>
      <p className="text-sm text-gray-500 max-w-sm">
        問題が解決しない場合は、ページを再読み込みしてください。
      </p>
      <button
        onClick={reset}
        className="px-4 py-2 rounded-lg bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors"
      >
        再試行
      </button>
    </div>
  );
}
