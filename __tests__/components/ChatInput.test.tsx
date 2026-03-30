import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChatInput from "../../app/components/ChatInput";
import { MAX_MESSAGE_LENGTH, MAX_IMAGE_SIZE_BYTES } from "../../lib/validation";

// FileReader をモック
function mockFileReader(result: string) {
  const instance = {
    readAsDataURL: vi.fn(function (this: typeof instance) {
      this.onload?.({ target: { result } } as ProgressEvent<FileReader>);
    }),
    onload: null as ((e: ProgressEvent<FileReader>) => void) | null,
  };
  vi.spyOn(global, "FileReader").mockImplementation(
    () => instance as unknown as FileReader
  );
  return instance;
}

describe("ChatInput", () => {
  const mockOnSend = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  // -----------------------------------------------------------------------
  // テキスト送信
  // -----------------------------------------------------------------------
  it("テキストを入力して送信ボタンをクリックすると onSend が呼ばれる", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "こんにちは");
    await user.click(screen.getByRole("button", { name: /送信/ }));

    expect(mockOnSend).toHaveBeenCalledTimes(1);
    expect(mockOnSend).toHaveBeenCalledWith("こんにちは", undefined);
  });

  it("Enter キーで onSend が呼ばれる", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "テストメッセージ");
    await user.keyboard("{Enter}");

    expect(mockOnSend).toHaveBeenCalledWith("テストメッセージ", undefined);
  });

  it("IME変換中 (nativeEvent.isComposing=true) の Enter では onSend が呼ばれない", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });

    fireEvent.change(textarea, { target: { value: "変換中テキスト" } });

    const composingEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      isComposing: true,
    });
    textarea.dispatchEvent(composingEvent);

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("IME変換確定後 (nativeEvent.isComposing=false) の Enter では onSend が呼ばれる", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });

    fireEvent.change(textarea, { target: { value: "確定テキスト" } });

    const confirmedEvent = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      isComposing: false,
    });
    textarea.dispatchEvent(confirmedEvent);

    expect(mockOnSend).toHaveBeenCalledWith("確定テキスト", undefined);
  });

  it("Shift+Enter では onSend が呼ばれない (改行のみ)", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "テスト");
    await user.keyboard("{Shift>}{Enter}{/Shift}");

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("disabled=true のとき送信ボタンが無効化されている", () => {
    render(<ChatInput onSend={mockOnSend} disabled />);

    expect(screen.getByRole("button", { name: /送信/ })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: /メッセージ入力/ })).toBeDisabled();
  });

  it("disabled=true のとき Enter キーを押しても onSend が呼ばれない", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} disabled />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "テスト");
    await user.keyboard("{Enter}");

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("空白のみのメッセージは送信されない", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "   ");
    await user.keyboard("{Enter}");

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("送信後に入力欄がクリアされる", async () => {
    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "テスト");
    await user.keyboard("{Enter}");

    expect(textarea).toHaveValue("");
  });

  it("文字数が上限以内のとき送信ボタンは有効", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    const button = screen.getByRole("button", { name: /送信/ });

    fireEvent.change(textarea, { target: { value: "a".repeat(MAX_MESSAGE_LENGTH) } });

    expect(button).not.toBeDisabled();
  });

  it("文字数が上限超過のとき送信ボタンが無効化される", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    const button = screen.getByRole("button", { name: /送信/ });

    fireEvent.change(textarea, { target: { value: "a".repeat(MAX_MESSAGE_LENGTH + 1) } });

    expect(button).toBeDisabled();
  });

  it("文字数が上限超過のとき Enter を押しても onSend が呼ばれない", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });

    fireEvent.change(textarea, { target: { value: "a".repeat(MAX_MESSAGE_LENGTH + 1) } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("文字入力時に文字数カウンターが表示される", () => {
    render(<ChatInput onSend={mockOnSend} />);
    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });

    fireEvent.change(textarea, { target: { value: "テスト" } });

    expect(screen.getByText(/3 \/ 8,000/)).toBeInTheDocument();
  });

  it("入力が空のときカウンターは表示されない", () => {
    render(<ChatInput onSend={mockOnSend} />);

    expect(screen.queryByText(/\/ 8,000/)).not.toBeInTheDocument();
  });

  // -----------------------------------------------------------------------
  // 画像添付
  // -----------------------------------------------------------------------
  it("画像添付ボタンが表示される", () => {
    render(<ChatInput onSend={mockOnSend} />);
    expect(screen.getByRole("button", { name: /画像を添付/ })).toBeInTheDocument();
  });

  it("有効な画像を選択するとプレビューが表示され、送信すると image が渡される", async () => {
    const dataUrl = "data:image/jpeg;base64,abc123";
    mockFileReader(dataUrl);

    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const textarea = screen.getByRole("textbox", { name: /メッセージ入力/ });
    await user.type(textarea, "この画像は？");

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const file = new File(["img"], "photo.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByAltText("添付画像")).toBeInTheDocument()
    );

    await user.click(screen.getByRole("button", { name: /送信/ }));

    expect(mockOnSend).toHaveBeenCalledWith("この画像は？", {
      data: "abc123",
      mimeType: "image/jpeg",
      previewUrl: dataUrl,
    });
  });

  it("画像のみ（テキストなし）でも送信できる", async () => {
    const dataUrl = "data:image/png;base64,xyz";
    mockFileReader(dataUrl);

    render(<ChatInput onSend={mockOnSend} />);

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const file = new File(["img"], "photo.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByAltText("添付画像")).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("button", { name: /送信/ }));

    expect(mockOnSend).toHaveBeenCalledWith("", {
      data: "xyz",
      mimeType: "image/png",
      previewUrl: dataUrl,
    });
  });

  it("対応外の画像形式を選択するとエラーが表示され onSend は呼ばれない", async () => {
    render(<ChatInput onSend={mockOnSend} />);

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    const file = new File(["data"], "file.bmp", { type: "image/bmp" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toBeInTheDocument()
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/JPEG.*PNG.*GIF.*WebP/);
    expect(mockOnSend).not.toHaveBeenCalled();
  });

  it("サイズ上限を超える画像を選択するとエラーが表示される", async () => {
    render(<ChatInput onSend={mockOnSend} />);

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    // MAX_IMAGE_SIZE_BYTES より大きいファイル
    const largeContent = new Uint8Array(MAX_IMAGE_SIZE_BYTES + 1);
    const file = new File([largeContent], "big.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toBeInTheDocument()
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/5MB/);
  });

  it("画像削除ボタンをクリックするとプレビューが消える", async () => {
    mockFileReader("data:image/jpeg;base64,abc");

    render(<ChatInput onSend={mockOnSend} />);

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["img"], "p.jpg", { type: "image/jpeg" })] },
    });

    await waitFor(() =>
      expect(screen.getByAltText("添付画像")).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole("button", { name: /画像を削除/ }));

    expect(screen.queryByAltText("添付画像")).not.toBeInTheDocument();
  });

  it("送信後に画像プレビューがクリアされる", async () => {
    mockFileReader("data:image/jpeg;base64,abc");

    const user = userEvent.setup();
    render(<ChatInput onSend={mockOnSend} />);

    const fileInput = document.querySelector(
      'input[type="file"]'
    ) as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(["img"], "p.jpg", { type: "image/jpeg" })] },
    });

    await waitFor(() =>
      expect(screen.getByAltText("添付画像")).toBeInTheDocument()
    );

    await user.type(screen.getByRole("textbox", { name: /メッセージ入力/ }), "説明して");
    await user.click(screen.getByRole("button", { name: /送信/ }));

    expect(screen.queryByAltText("添付画像")).not.toBeInTheDocument();
  });
});
