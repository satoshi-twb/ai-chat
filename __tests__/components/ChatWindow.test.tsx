import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ChatWindow from "../../app/components/ChatWindow";
import type { Message } from "../../app/components/ChatWindow";

// MessageBubble 内の react-markdown をモック
vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => (
    <div data-testid="markdown-content">{children}</div>
  ),
}));

vi.mock("rehype-highlight", () => ({ default: () => {} }));

// scrollIntoView は jsdom に未実装なのでスタブ
Element.prototype.scrollIntoView = vi.fn();

describe("ChatWindow", () => {
  it("メッセージが空のとき空状態メッセージを表示する", () => {
    render(<ChatWindow messages={[]} />);
    expect(screen.getByText(/会話を始めましょう/)).toBeInTheDocument();
  });

  it("メッセージ一覧が正しく描画される", () => {
    const messages: Message[] = [
      { role: "user", content: "こんにちは" },
      { role: "assistant", content: "こんにちは！" },
    ];
    render(<ChatWindow messages={messages} />);

    expect(screen.getByText("こんにちは")).toBeInTheDocument();
    expect(screen.getByText("こんにちは！")).toBeInTheDocument();
  });

  it("複数のメッセージが全て描画される", () => {
    const messages: Message[] = [
      { role: "user", content: "質問1" },
      { role: "assistant", content: "回答1" },
      { role: "user", content: "質問2" },
      { role: "assistant", content: "回答2" },
    ];
    render(<ChatWindow messages={messages} />);

    expect(screen.getByText("質問1")).toBeInTheDocument();
    expect(screen.getByText("回答1")).toBeInTheDocument();
    expect(screen.getByText("質問2")).toBeInTheDocument();
    expect(screen.getByText("回答2")).toBeInTheDocument();
  });

  it("isStreaming=true のときタイピングインジケーターが表示される", () => {
    const messages: Message[] = [{ role: "user", content: "テスト" }];
    render(<ChatWindow messages={messages} isStreaming />);

    expect(screen.getByTestId("typing-indicator")).toBeInTheDocument();
  });

  it("isStreaming=false のときタイピングインジケーターが表示されない", () => {
    const messages: Message[] = [{ role: "user", content: "テスト" }];
    render(<ChatWindow messages={messages} isStreaming={false} />);

    expect(screen.queryByTestId("typing-indicator")).not.toBeInTheDocument();
  });

  it("isStreaming=true かつ messages が空でも空状態メッセージは出ない", () => {
    render(<ChatWindow messages={[]} isStreaming />);

    expect(screen.queryByText(/会話を始めましょう/)).not.toBeInTheDocument();
    expect(screen.getByTestId("typing-indicator")).toBeInTheDocument();
  });

  it("メッセージ追加時に scrollIntoView が呼ばれる", () => {
    const { rerender } = render(<ChatWindow messages={[]} />);

    const spy = vi.spyOn(Element.prototype, "scrollIntoView");
    rerender(
      <ChatWindow messages={[{ role: "user", content: "新しいメッセージ" }]} />
    );

    expect(spy).toHaveBeenCalled();
  });
});
