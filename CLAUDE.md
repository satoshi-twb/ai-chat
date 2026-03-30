# AI Chat プロジェクト

## プロジェクト概要

Anthropic Claude API を使った汎用 AI アシスタント Web アプリケーション。Next.js (App Router) で構築し、Google Cloud Run にデプロイする。

## 技術スタック

| 領域 | 技術 |
|------|------|
| フレームワーク | Next.js 14+ (App Router) |
| AI プロバイダー | Anthropic Claude (`claude-sonnet-4-6`) |
| DB | MongoDB (会話履歴の永続化) |
| ODM | Mongoose |
| テスト | Vitest + @testing-library/react |
| スタイリング | Tailwind CSS |
| Markdown | react-markdown + rehype-highlight |
| デプロイ | Google Cloud Run |

## アーキテクチャ

```
app/
├── page.tsx              # チャット UI メインページ
├── api/
│   ├── chat/
│   │   └── route.ts      # ストリーミングチャット API エンドポイント
│   └── conversations/
│       └── route.ts      # 会話履歴 CRUD API
├── components/
│   ├── ChatWindow.tsx    # メッセージ一覧表示
│   ├── MessageBubble.tsx # 個別メッセージ (Markdown レンダリング含む)
│   └── ChatInput.tsx     # 入力フォーム
├── lib/
│   ├── anthropic.ts      # Anthropic クライアント初期化
│   └── mongodb.ts        # MongoDB 接続管理
└── models/
    └── Conversation.ts   # Mongoose スキーマ
```

## 主要仕様

### チャット API (`POST /api/chat`)
- Anthropic `claude-sonnet-4-6` モデルを使用
- **ストリーミングレスポンス必須**: `stream: true` で Server-Sent Events (SSE) として返す
- 会話は MongoDB に永続化する
- 認証なし (誰でもアクセス可)

### 会話履歴
- MongoDB に会話ごとのドキュメントとして保存
- スキーマ: `{ sessionId, messages: [{ role, content, timestamp }], createdAt, updatedAt }`
- セッション ID はクライアント側で生成・管理 (例: `crypto.randomUUID()`)

### システムプロンプト
- 環境変数 `SYSTEM_PROMPT` で設定
- 未設定時はデフォルト値にフォールバック

### Markdown レンダリング
- AI の回答は `react-markdown` でレンダリングする
- コードブロックにはシンタックスハイライトを適用する

## 環境変数

```env
# 必須
ANTHROPIC_API_KEY=sk-ant-...
MONGODB_URI=mongodb+srv://...

# オプション
SYSTEM_PROMPT="あなたは親切なAIアシスタントです。"
NEXT_PUBLIC_APP_NAME="AI Chat"
```

## 開発セットアップ

```bash
npm install
cp .env.example .env.local
# .env.local に ANTHROPIC_API_KEY と MONGODB_URI を設定

npm run dev      # 開発サーバー起動 (localhost:3000)
npm run test     # Vitest でテスト実行
npm run build    # プロダクションビルド
```

## デプロイ (Google Cloud Run)

```bash
# コンテナビルド & プッシュ
docker build -t gcr.io/[PROJECT_ID]/ai-chat .
docker push gcr.io/[PROJECT_ID]/ai-chat

# Cloud Run にデプロイ
gcloud run deploy ai-chat \
  --image gcr.io/[PROJECT_ID]/ai-chat \
  --platform managed \
  --region asia-northeast1 \
  --set-env-vars ANTHROPIC_API_KEY=...,MONGODB_URI=...
```

## テスト方針

- テストフレームワーク: **Vitest + @testing-library/react**
- 意味のないアサーション (`expect(true).toBe(true)`) は禁止
- 各テストは具体的な入力と期待される出力を検証すること
- API エンドポイントは実際の HTTP レスポンスを検証すること (モックは最小限に)
- 境界値・異常系・エラーケースも必ずカバーすること

```
__tests__/
├── components/       # コンポーネントテスト
├── api/              # API ルートテスト
└── lib/              # ユーティリティテスト
```

## コーディング規約

- **TypeScript 必須**: `any` 型は使用禁止
- API キーや秘密情報はコードにハードコードしない (環境変数を使う)
- Anthropic SDK は `@anthropic-ai/sdk` を使用
- MongoDB 接続はシングルトンパターンで管理 (`lib/mongodb.ts`)
- ストリーミングには Next.js の `ReadableStream` + `StreamingTextResponse` を使用
