/**
 * In-memory スライディングウィンドウ方式のレート制限。
 * サーバー再起動でリセットされる。
 * 複数インスタンス構成 (Cloud Run 複数コンテナ) では Redis ベースへの移行を推奨。
 */

export const RATE_LIMIT_MAX = 20;          // ウィンドウあたりの最大リクエスト数
export const RATE_LIMIT_WINDOW_MS = 60_000; // 1 分

interface IPRecord {
  timestamps: number[];
}

const store = new Map<string, IPRecord>();

// 5 分ごとに期限切れエントリを削除してメモリリークを防ぐ
const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [key, record] of store.entries()) {
    record.timestamps = record.timestamps.filter(
      (t) => now - t < RATE_LIMIT_WINDOW_MS
    );
    if (record.timestamps.length === 0) store.delete(key);
  }
}, 5 * 60_000);

// Node.js 環境ではプロセス終了を妨げない
(cleanup as NodeJS.Timeout).unref?.();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

/**
 * @param key — IP アドレスなどの識別キー
 */
export function checkRateLimit(key: string): RateLimitResult {
  const now = Date.now();
  const record = store.get(key) ?? { timestamps: [] };

  // ウィンドウ外のタイムスタンプを削除
  record.timestamps = record.timestamps.filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );

  if (record.timestamps.length >= RATE_LIMIT_MAX) {
    const retryAfterMs = RATE_LIMIT_WINDOW_MS - (now - record.timestamps[0]);
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  record.timestamps.push(now);
  store.set(key, record);

  return {
    allowed: true,
    remaining: RATE_LIMIT_MAX - record.timestamps.length,
    retryAfterMs: 0,
  };
}

/** テスト用: ストアをリセットする */
export function _resetStore(): void {
  store.clear();
}
