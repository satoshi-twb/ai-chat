import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// mongoose をモックして実際のDB接続なしにテストする
vi.mock("mongoose", async () => {
  const mockMongoose = {
    connect: vi.fn(),
    models: {},
    model: vi.fn(),
    Schema: vi.fn(),
    connection: { readyState: 0 },
  };
  return { default: mockMongoose };
});

describe("connectToDatabase", () => {
  const ORIGINAL_ENV = process.env;

  beforeEach(() => {
    // グローバルキャッシュをリセット
    global.mongooseCache = { conn: null, promise: null };
    process.env = { ...ORIGINAL_ENV };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = ORIGINAL_ENV;
    vi.restoreAllMocks();
  });

  it("MONGODB_URI が未設定の場合、モジュールロード時にエラーをスローする", async () => {
    process.env.MONGODB_URI = undefined as unknown as string;
    delete process.env.MONGODB_URI;

    await expect(
      import("../../lib/mongodb")
    ).rejects.toThrow("環境変数 MONGODB_URI が設定されていません。");
  });

  it("接続成功時に mongoose インスタンスを返す", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/test";

    const mongoose = (await import("mongoose")).default;
    const fakeInstance = { conn: "mocked" } as unknown as typeof mongoose;
    vi.mocked(mongoose.connect).mockResolvedValueOnce(fakeInstance);

    const { connectToDatabase } = await import("../../lib/mongodb");
    const result = await connectToDatabase();

    expect(mongoose.connect).toHaveBeenCalledWith(
      "mongodb://localhost:27017/test",
      { bufferCommands: false }
    );
    expect(result).toBe(fakeInstance);
  });

  it("2回目の呼び出しはキャッシュされた接続を返す (connect を再呼び出しない)", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/test";

    const mongoose = (await import("mongoose")).default;
    const fakeInstance = { conn: "mocked" } as unknown as typeof mongoose;
    vi.mocked(mongoose.connect).mockResolvedValueOnce(fakeInstance);

    const { connectToDatabase } = await import("../../lib/mongodb");
    await connectToDatabase();
    await connectToDatabase();

    expect(mongoose.connect).toHaveBeenCalledTimes(1);
  });

  it("接続失敗時にエラーをスローし、キャッシュをクリアする", async () => {
    process.env.MONGODB_URI = "mongodb://invalid:27017/test";

    const mongoose = (await import("mongoose")).default;
    vi.mocked(mongoose.connect).mockRejectedValueOnce(
      new Error("接続失敗")
    );

    const { connectToDatabase } = await import("../../lib/mongodb");

    await expect(connectToDatabase()).rejects.toThrow("接続失敗");
    // 失敗後にキャッシュの promise がクリアされる
    expect(global.mongooseCache.promise).toBeNull();
  });
});
