/** 1 メッセージあたりの最大文字数 */
export const MAX_MESSAGE_LENGTH = 8000;

/** 1 会話あたりの最大メッセージ保持件数 (ユーザー + アシスタント合算) */
export const MAX_HISTORY_MESSAGES = 100;

/** 添付画像の最大ファイルサイズ (5MB) */
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

/** 添付画像の許可 MIME タイプ */
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_TYPES)[number];

/** 許可された画像 MIME タイプかどうかを検証する */
export function isAllowedImageType(value: string): value is AllowedImageMimeType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);
}

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** UUID v4 形式かどうかを検証する */
export function isValidUUID(value: string): boolean {
  return UUID_V4_REGEX.test(value);
}
