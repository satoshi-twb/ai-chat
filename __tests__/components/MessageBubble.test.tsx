import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MessageBubble from "../../app/components/MessageBubble";

// react-markdown / rehype-highlight はライブラリの動作をテストするのではなく
// コンポーネントの振る舞いをテストするためモックする
vi.mock("react-markdown", () => ({
  default: ({ children }: { children: string }) => (
    <div data-testid="markdown-content">{children}</div>
  ),
}));

vi.mock("rehype-highlight", () => ({ default: () => {} }));

describe("MessageBubble", () => {
  it("user ロールのメッセージは右寄せで表示される", () => {
    const { container } = render(
      <MessageBubble role="user" content="こんにちは" />
    );
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain("justify-end");
  });

  it("assistant ロールのメッセージは左寄せで表示される", () => {
    const { container } = render(
      <MessageBubble role="assistant" content="お元気ですか？" />
    );
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.className).toContain("justify-start");
  });

  it("user メッセージのバブルは青色クラスを持つ", () => {
    render(<MessageBubble role="user" content="テスト" />);
    const bubble = document.querySelector("[data-role='user']");
    expect(bubble?.className).toContain("bg-blue-500");
  });

  it("assistant メッセージのバブルはグレー色クラスを持つ", () => {
    render(<MessageBubble role="assistant" content="テスト" />);
    const bubble = document.querySelector("[data-role='assistant']");
    expect(bubble?.className).toContain("bg-gray-100");
  });

  it("user メッセージはプレーンテキストとして表示される", () => {
    render(<MessageBubble role="user" content="プレーンテキスト" />);
    expect(screen.getByText("プレーンテキスト")).toBeInTheDocument();
    expect(screen.queryByTestId("markdown-content")).not.toBeInTheDocument();
  });

  it("assistant メッセージは Markdown コンポーネントを通して表示される", () => {
    render(<MessageBubble role="assistant" content="**太字**テキスト" />);
    const markdownEl = screen.getByTestId("markdown-content");
    expect(markdownEl).toBeInTheDocument();
    expect(markdownEl.textContent).toContain("**太字**テキスト");
  });

  it("user アバターに 'You' が表示される", () => {
    render(<MessageBubble role="user" content="テスト" />);
    expect(screen.getByText("You")).toBeInTheDocument();
  });

  it("assistant アバターに 'AI' が表示される", () => {
    render(<MessageBubble role="assistant" content="テスト" />);
    expect(screen.getByText("AI")).toBeInTheDocument();
  });
});
