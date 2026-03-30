import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  checkRateLimit,
  _resetStore,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
} from "../../lib/rateLimit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    _resetStore();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("初回リクエストは許可される", () => {
    const result = checkRateLimit("1.2.3.4");
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(RATE_LIMIT_MAX - 1);
    expect(result.retryAfterMs).toBe(0);
  });

  it("上限未満のリクエストはすべて許可される", () => {
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      const result = checkRateLimit("1.2.3.4");
      expect(result.allowed).toBe(true);
    }
  });

  it("上限に達したリクエストは拒否される", () => {
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      checkRateLimit("1.2.3.4");
    }
    const result = checkRateLimit("1.2.3.4");
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterMs).toBeGreaterThan(0);
  });

  it("異なる IP は独立してカウントされる", () => {
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      checkRateLimit("1.2.3.4");
    }
    // 別 IP はまだ許可される
    const result = checkRateLimit("5.6.7.8");
    expect(result.allowed).toBe(true);
  });

  it("ウィンドウ経過後は再びリクエストが許可される", () => {
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      checkRateLimit("1.2.3.4");
    }
    // 制限に達している
    expect(checkRateLimit("1.2.3.4").allowed).toBe(false);

    // ウィンドウを超えて時間を進める
    vi.advanceTimersByTime(RATE_LIMIT_WINDOW_MS + 1);

    // 再び許可される
    const result = checkRateLimit("1.2.3.4");
    expect(result.allowed).toBe(true);
  });

  it("retryAfterMs はウィンドウの残り時間を示す", () => {
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      checkRateLimit("1.2.3.4");
    }
    // 10 秒後に制限超過
    vi.advanceTimersByTime(10_000);
    const result = checkRateLimit("1.2.3.4");

    expect(result.allowed).toBe(false);
    // ウィンドウの残り: RATE_LIMIT_WINDOW_MS - 10_000ms (最初のタイムスタンプからの経過時間)
    expect(result.retryAfterMs).toBeLessThanOrEqual(RATE_LIMIT_WINDOW_MS);
    expect(result.retryAfterMs).toBeGreaterThan(0);
  });
});
