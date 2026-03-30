import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Toast from "../../app/components/Toast";

// タイマー系テスト: fake timers を使用
describe("Toast (タイマー)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("duration 経過後に onClose が呼ばれる", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<Toast message="テスト" onClose={onClose} duration={3000} />);

    expect(onClose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("duration 未満では onClose が呼ばれない", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<Toast message="テスト" onClose={onClose} duration={3000} />);

    vi.advanceTimersByTime(2999);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("デフォルト duration は 4000ms", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(<Toast message="テスト" onClose={onClose} />);

    vi.advanceTimersByTime(3999);
    expect(onClose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("アンマウント時にタイマーがクリアされる (メモリリークなし)", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const { unmount } = render(<Toast message="テスト" onClose={onClose} duration={3000} />);

    unmount();
    vi.advanceTimersByTime(3000);
    expect(onClose).not.toHaveBeenCalled();
  });
});

// レンダリング・操作系テスト: real timers を使用
describe("Toast (レンダリング・操作)", () => {
  it("メッセージが表示される", () => {
    render(<Toast message="エラーが発生しました" onClose={vi.fn()} />);
    expect(screen.getByText("エラーが発生しました")).toBeInTheDocument();
  });

  it("role='alert' が設定されている", () => {
    render(<Toast message="テスト" onClose={vi.fn()} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("閉じるボタンをクリックすると onClose が呼ばれる", () => {
    const onClose = vi.fn();
    render(<Toast message="テスト" onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: /閉じる/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
