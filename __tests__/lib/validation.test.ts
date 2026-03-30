import { describe, it, expect } from "vitest";
import { isValidUUID, MAX_MESSAGE_LENGTH, MAX_HISTORY_MESSAGES } from "../../lib/validation";

describe("isValidUUID", () => {
  it("有効な UUID v4 を受け入れる", () => {
    expect(isValidUUID("f47ac10b-58cc-4372-a567-0e02b2c3d479")).toBe(true);
    expect(isValidUUID("a1b2c3d4-e5f6-4a78-8012-b3c4d5e6f789")).toBe(true);
    expect(isValidUUID("00000000-0000-4000-a000-000000000000")).toBe(true);
    // variant: 8,9,a,b
    expect(isValidUUID("00000000-0000-4000-8000-000000000000")).toBe(true);
    expect(isValidUUID("00000000-0000-4000-9000-000000000000")).toBe(true);
    expect(isValidUUID("00000000-0000-4000-b000-000000000000")).toBe(true);
  });

  it("大文字でも有効な UUID v4 を受け入れる", () => {
    expect(isValidUUID("F47AC10B-58CC-4372-A567-0E02B2C3D479")).toBe(true);
  });

  it("version が 4 以外の UUID を拒否する", () => {
    expect(isValidUUID("550e8400-e29b-31d4-a716-446655440000")).toBe(false); // v3
    expect(isValidUUID("550e8400-e29b-51d4-a716-446655440000")).toBe(false); // v5
  });

  it("ハイフンなしの UUID を拒否する", () => {
    expect(isValidUUID("f47ac10b58cc4372a5670e02b2c3d479")).toBe(false);
  });

  it("空文字列を拒否する", () => {
    expect(isValidUUID("")).toBe(false);
  });

  it("任意の文字列を拒否する", () => {
    expect(isValidUUID("session-001")).toBe(false);
    expect(isValidUUID("not-a-uuid")).toBe(false);
    expect(isValidUUID("123")).toBe(false);
  });

  it("桁数が不正な UUID を拒否する", () => {
    expect(isValidUUID("f47ac10b-58cc-4372-a567-0e02b2c3d47")).toBe(false);   // 短い
    expect(isValidUUID("f47ac10b-58cc-4372-a567-0e02b2c3d4799")).toBe(false); // 長い
  });
});

describe("MAX_MESSAGE_LENGTH", () => {
  it("8000 である", () => {
    expect(MAX_MESSAGE_LENGTH).toBe(8000);
  });
});

describe("MAX_HISTORY_MESSAGES", () => {
  it("100 である", () => {
    expect(MAX_HISTORY_MESSAGES).toBe(100);
  });
});
