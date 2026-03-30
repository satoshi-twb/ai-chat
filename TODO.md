# AI Chat - 実装 TODO リスト

## フェーズ 1: プロジェクト初期セットアップ

- [x] Next.js プロジェクト作成 (`npx create-next-app@latest --typescript --tailwind --app`)
- [x] 依存パッケージのインストール
  - [x] `@anthropic-ai/sdk`
  - [x] `mongoose`
  - [x] `react-markdown`
  - [x] `rehype-highlight`
  - [x] `highlight.js`
- [x] 開発用依存パッケージのインストール
  - [x] `vitest`
  - [x] `@vitejs/plugin-react`
  - [x] `@testing-library/react`
  - [x] `@testing-library/user-event`
  - [x] `jsdom`
- [x] `.env.example` ファイル作成 (`ANTHROPIC_API_KEY`, `MONGODB_URI`, `SYSTEM_PROMPT`, `NEXT_PUBLIC_APP_NAME`)
- [x] `.env.local` に実際の値を設定
- [x] `vitest.config.ts` を作成・設定
- [x] `tsconfig.json` の設定確認 (`strict: true`)
- [x] `.gitignore` に `.env.local` が含まれていることを確認

---

## フェーズ 2: バックエンド基盤

### 2-1. MongoDB 接続

- [x] `lib/mongodb.ts` を作成 (シングルトンパターンで接続管理)
- [x] 接続エラー時のハンドリングを実装
- [x] テスト: `__tests__/lib/mongodb.test.ts`
  - [x] 接続成功ケース
  - [x] 接続失敗ケース (URI 不正など)

### 2-2. Mongoose スキーマ / モデル

- [x] `models/Conversation.ts` を作成
  - [x] スキーマ定義: `{ sessionId, messages: [{ role, content, timestamp }], createdAt, updatedAt }`
  - [x] `role` は `"user" | "assistant"` に型を制約
- [x] テスト: `__tests__/models/Conversation.test.ts`
  - [x] 正常なドキュメントの作成・保存
  - [x] 必須フィールド欠損時のバリデーションエラー
  - [x] メッセージの追加

### 2-3. Anthropic クライアント

- [x] `lib/anthropic.ts` を作成 (クライアント初期化、`SYSTEM_PROMPT` フォールバック込み)
- [x] テスト: `__tests__/lib/anthropic.test.ts`
  - [x] `SYSTEM_PROMPT` 未設定時にデフォルト値が使われる
  - [x] `ANTHROPIC_API_KEY` 未設定時にエラーをスロー

---

## フェーズ 3: API エンドポイント

### 3-1. チャット API

- [x] `app/api/chat/route.ts` を作成
  - [x] `POST` ハンドラ: `{ sessionId, message }` を受け取る
  - [x] MongoDB から既存の会話履歴を取得
  - [x] Anthropic API へストリーミングリクエスト (`stream: true`)
  - [x] SSE (`ReadableStream`) でクライアントにストリーミング返却
  - [x] ストリーム完了後に会話履歴を MongoDB に保存
  - [x] エラー時: 400 / 500 を適切に返す
- [x] テスト: `__tests__/api/chat.test.ts`
  - [x] 正常なストリーミングレスポンスの返却
  - [x] `sessionId` 未指定時の 400 エラー
  - [x] Anthropic API エラー時の 500 エラー

### 3-2. 会話履歴 API

- [x] `app/api/conversations/route.ts` を作成
  - [x] `GET`: `?sessionId=xxx` で会話履歴を取得
  - [x] `DELETE`: `?sessionId=xxx` で会話履歴を削除
- [x] テスト: `__tests__/api/conversations.test.ts`
  - [x] 存在する `sessionId` の履歴取得
  - [x] 存在しない `sessionId` の 404 エラー
  - [x] 削除の正常動作

---

## フェーズ 4: フロントエンド

### 4-1. ChatInput コンポーネント

- [x] `app/components/ChatInput.tsx` を作成
  - [x] テキストエリア + 送信ボタン
  - [x] `Enter` で送信、`Shift+Enter` で改行
  - [x] 送信中は入力・ボタンを無効化
- [x] テスト: `__tests__/components/ChatInput.test.tsx`
  - [x] テキスト入力後に送信ハンドラが呼ばれる
  - [x] `Shift+Enter` で送信されない
  - [x] `disabled` 中は送信できない

### 4-2. MessageBubble コンポーネント

- [x] `app/components/MessageBubble.tsx` を作成
  - [x] `role: "user" | "assistant"` に応じたスタイル出し分け
  - [x] `react-markdown` + `rehype-highlight` で Markdown レンダリング
  - [x] コードブロックのシンタックスハイライト
- [x] テスト: `__tests__/components/MessageBubble.test.tsx`
  - [x] user/assistant で異なる CSS クラスが適用される
  - [x] Markdown (`**bold**`, `# heading`, コードブロック) が正しくレンダリングされる

### 4-3. ChatWindow コンポーネント

- [x] `app/components/ChatWindow.tsx` を作成
  - [x] `MessageBubble` のリストを表示
  - [x] 新しいメッセージが来たら自動スクロール (最下部へ)
  - [x] ストリーミング中のローディング表示 (タイピングインジケーター)
- [x] テスト: `__tests__/components/ChatWindow.test.tsx`
  - [x] メッセージ一覧が正しく描画される
  - [x] 空メッセージ時に空状態が表示される

### 4-4. メインページ

- [x] `app/page.tsx` を作成
  - [x] ページ初期化時に `sessionId` を `crypto.randomUUID()` で生成 (localStorage に保持)
  - [x] ページロード時に既存の会話履歴を `GET /api/conversations` で取得
  - [x] `ChatInput` の送信イベントで `POST /api/chat` を呼び出し
  - [x] SSE ストリームを受信してメッセージを逐次更新
  - [x] 会話リセットボタン (履歴削除 + 新 `sessionId` 生成)

---

## フェーズ 5: デプロイ準備

- [x] `Dockerfile` を作成 (マルチステージビルド)
- [x] `.dockerignore` を作成
- [x] `next.config.ts` を確認 (出力設定: `output: "standalone"`)
- [x] Cloud Run 向けの `PORT` 環境変数対応確認
- [x] GitHub Actions CI パイプライン作成 (lint + test + build)
  - [x] `npm run lint`
  - [x] `npm run test`
  - [x] `npm run build`

---

## フェーズ 6: 品質・仕上げ

- [x] 全コンポーネントのレスポンシブ対応確認 (モバイル)
- [x] エラー状態の UI 表示 (API 失敗時のトースト通知など)
- [x] ページタイトル・ favicon 設定 (`NEXT_PUBLIC_APP_NAME` を使用)
- [x] `highlight.js` テーマの選定・適用
- [x] テストカバレッジ確認 (`vitest --coverage`)
- [x] `README.md` の作成 (セットアップ手順、デプロイ手順)

---

## フェーズ 7: セキュリティ強化

- [x] メッセージ長バリデーションの追加
  - [x] `lib/validation.ts` を作成 (`MAX_MESSAGE_LENGTH = 8000`, `isValidUUID()`)
  - [x] `app/api/chat/route.ts`: `message` が 8,000 文字超の場合 400 を返す
  - [x] `app/components/ChatInput.tsx`: フロントエンド側でも文字数カウンター表示・送信ブロック
- [x] `sessionId` フォーマットバリデーション
  - [x] API 側で UUID v4 形式チェック (正規表現) を追加 (`lib/validation.ts`)
  - [x] `app/api/chat/route.ts` / `app/api/conversations/route.ts`: 不正な形式の場合 400 を返す
- [x] API レート制限の実装
  - [x] `lib/rateLimit.ts` を作成 (IP ベース・スライディングウィンドウ方式、20 req/分)
  - [x] `app/api/chat/route.ts` にレート制限を追加
  - [x] 制限超過時に 429 + `Retry-After` ヘッダーを返す
- [x] テスト
  - [x] `__tests__/lib/validation.test.ts` (8 tests)
  - [x] `__tests__/lib/rateLimit.test.ts` (6 tests)
  - [x] `__tests__/api/chat.test.ts` 更新 (UUID バリデーション・文字数・429 テスト追加)
  - [x] `__tests__/api/conversations.test.ts` 更新 (UUID バリデーションテスト追加)
  - [x] `__tests__/components/ChatInput.test.tsx` 更新 (文字数上限テスト追加)

---

## フェーズ 8: 堅牢性向上

### 8-1. ストリーム・通信

- [x] `app/page.tsx`: `AbortController` を導入してストリームキャンセルに対応
  - [x] `handleSend` 開始時に `AbortController` を生成し `fetch` に渡す
  - [x] コンポーネントアンマウント時に `abort()` を呼ぶ (useEffect クリーンアップ)
  - [x] `try/finally` で `reader.cancel()` を確実に呼び出してリソース解放
  - [x] `AbortError` はエラートースト非表示・空応答メッセージを除去して静かに終了
- [x] `app/page.tsx`: ストリーミング中断ボタンの追加
  - [x] ストリーミング中はヘッダーの「新しい会話」を「停止」ボタンに切り替え

### 8-2. 会話履歴

- [x] `lib/validation.ts`: `MAX_HISTORY_MESSAGES = 100` 定数を追加
- [x] `app/api/chat/route.ts`: 会話履歴サイズの上限設定
  - [x] ストリーム完了後、100 件超の古いメッセージを `slice` で削除してから保存
- [x] `app/page.tsx`: `handleReset` を `try/catch` ベースに整理
  - [x] DELETE 失敗時もエラートーストを表示しつつ、ローカルセッションは必ずリセット

### 8-3. Toast メモリリーク修正

- [x] `app/page.tsx`: `onClose` コールバックを `useCallback` でメモ化
  - [x] 毎レンダーごとに新しい関数が渡されて Toast タイマーがリセットされる問題を修正

### テスト

- [x] `__tests__/lib/validation.test.ts`: `MAX_HISTORY_MESSAGES` テスト追加
- [x] `__tests__/api/chat.test.ts`: 履歴上限トリム・保持の 2 テスト追加

---

## フェーズ 9: テスト補強

- [x] `app/page.tsx` の統合テスト作成 (`__tests__/page.test.tsx`)
  - [x] セッション ID の初期化と `localStorage` 連携
  - [x] 初期表示時に会話履歴 API を呼び出して表示する
  - [x] メッセージ送信からストリーミング受信までの一連フロー
  - [x] エラー発生時に Toast が表示される
  - [x] 「新しい会話」ボタンで履歴がリセットされる
- [x] `__tests__/components/ChatInput.test.tsx`: IME テストの精度向上
  - [x] `e.nativeEvent.isComposing` が実際に参照されることを検証するテストに修正
- [x] `__tests__/api/chat.test.ts`: ストリーム中断エラーのテスト追加
  - [x] ストリーム途中でエラーが発生した場合の `controller.error()` 動作を検証

---

## フェーズ 10: UX 改善

- [x] `app/components/ChatInput.tsx`: 送信後にテキストエリアへフォーカスを戻す
  - [x] `handleSend` 完了後に `textarea.focus()` を呼ぶ (`useRef` を使用)
- [x] `app/components/ChatWindow.tsx`: スマート自動スクロールに変更
  - [x] ユーザーが手動で上にスクロールしている場合は自動スクロールしない
  - [x] スクロール位置が最下部付近のときのみ自動スクロールする
- [x] `app/error.tsx` を作成 (Next.js グローバルエラーバウンダリ)
  - [x] 未捕捉エラー発生時にユーザーフレンドリーな画面を表示
  - [x] 「再試行」ボタンを設置

---

## フェーズ 11: 運用強化

### 11-1. ヘルスチェック

- [x] `app/api/health/route.ts` を作成
  - [x] `GET /api/health` で MongoDB 接続確認 + 200 OK を返す
  - [x] Cloud Run / ロードバランサーのヘルスチェック用途
  - [x] テスト: `__tests__/api/health.test.ts`

### 11-2. ログ

- [x] API ルートのログを構造化 JSON 形式に統一
  - [x] `console.error` を `{ level, message, error, path, timestamp }` 形式に変更
  - [x] Cloud Logging での検索・集計を可能にする

### 11-3. CI / デプロイ

- [x] `.github/workflows/ci.yml`: Docker ビルド検証ステップを追加
  - [x] `docker build -t ai-chat:test .` を CI に組み込み、Dockerfile の破損を早期検出
- [x] `Makefile`: `docker-run` をシークレット安全な方式に変更
  - [x] `grep` + shell 展開による変数渡しを `--env-file .env.local` 方式に変更
- [x] `Makefile`: `setup-secrets` ターゲットを追加
  - [x] `.env.local` の値を Google Cloud Secret Manager に登録するコマンドをまとめる

---

## 完了チェックリスト

- [x] `npm run dev` でローカル起動確認
- [x] `npm run test` が全件グリーン (108 tests / 13 files)
- [x] `npm run build` がエラーなし
- [x] Docker ビルド & ローカル動作確認
- [x] Cloud Run デプロイ & 疎通確認 (`make deploy-secrets PROJECT_ID=<your-project>` で実施)
