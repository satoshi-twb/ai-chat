# AI Chat

Anthropic Claude を使った汎用 AI アシスタント Web アプリケーション。
Next.js (App Router) + MongoDB で構築し、Google Cloud Run にデプロイします。

## スクリーンショット

```
┌──────────────────────────────┐
│  AI Chat          [新しい会話] │
├──────────────────────────────┤
│                              │
│        👋 会話を始めましょう     │
│                              │
│  ───────────────────────     │
│           こんにちは！  [You]   │
│  [AI] こんにちは！何かお手伝い  │
│       できることはありますか？   │
│                              │
├──────────────────────────────┤
│ [テキスト入力欄...    ] [送信]  │
└──────────────────────────────┘
```

## 技術スタック

| 領域             | 技術                                |
| ---------------- | ----------------------------------- |
| フレームワーク   | Next.js 15 (App Router)             |
| AI プロバイダー  | Anthropic Claude (`claude-sonnet-4-6`) |
| データベース     | MongoDB + Mongoose                  |
| スタイリング     | Tailwind CSS                        |
| Markdown         | react-markdown + rehype-highlight   |
| テスト           | Vitest + @testing-library/react     |
| デプロイ         | Google Cloud Run                    |

## 主な機能

- **リアルタイムストリーミング** — AI の返答を文字単位でリアルタイム表示
- **会話履歴の永続化** — MongoDB にセッション単位で保存・復元
- **Markdown レンダリング** — コードブロックのシンタックスハイライト対応
- **レスポンシブ対応** — モバイル・デスクトップ両対応

---

## セットアップ

### 必要環境

- Node.js 22+
- npm 10+
- MongoDB Atlas アカウント (または MongoDB ローカル)
- Anthropic API キー

### 1. リポジトリのクローン

```bash
git clone <repository-url>
cd ai-chat
```

### 2. 依存パッケージのインストール

```bash
npm install
```

### 3. 環境変数の設定

```bash
cp .env.example .env.local
```

`.env.local` を編集して実際の値を設定してください。

```env
# 必須
ANTHROPIC_API_KEY=sk-ant-xxxxxxxxxxxxxxxx
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<dbname>

# オプション
SYSTEM_PROMPT="あなたは親切なAIアシスタントです。日本語で回答してください。"
NEXT_PUBLIC_APP_NAME="AI Chat"
```

### 4. 開発サーバーの起動

```bash
npm run dev
```

ブラウザで [http://localhost:3000](http://localhost:3000) を開きます。

---

## コマンド一覧

```bash
npm run dev          # 開発サーバー起動
npm run build        # プロダクションビルド
npm run start        # プロダクションサーバー起動
npm run lint         # ESLint チェック
npm run test         # テスト実行 (ウォッチモード)
npm run test:coverage # テスト + カバレッジレポート
```

---

## テスト

```bash
# 全テスト実行
npm run test -- --run

# カバレッジ付きで実行
npm run test:coverage
```

テストファイルの配置:

```
__tests__/
├── api/
│   ├── chat.test.ts          # POST /api/chat
│   └── conversations.test.ts # GET/DELETE /api/conversations
├── components/
│   ├── ChatInput.test.tsx
│   ├── ChatWindow.test.tsx
│   ├── MessageBubble.test.tsx
│   └── Toast.test.tsx
├── lib/
│   ├── anthropic.test.ts
│   └── mongodb.test.ts
└── models/
    └── Conversation.test.ts
```

---

## デプロイ

### Docker でローカル動作確認

```bash
# ビルド
docker build -t ai-chat .

# 起動 (環境変数を渡す)
docker run -p 8080:8080 \
  -e ANTHROPIC_API_KEY=sk-ant-xxx \
  -e MONGODB_URI=mongodb+srv://... \
  ai-chat

# ブラウザで http://localhost:8080 を開く
```

### Google Cloud Run へのデプロイ

#### 前提条件

- Google Cloud SDK インストール済み (`gcloud` コマンドが使えること)
- Artifact Registry リポジトリの作成済み

#### 手順

```bash
# 1. Google Cloud にログイン
gcloud auth login
gcloud config set project <PROJECT_ID>

# 2. Docker イメージをビルドして Artifact Registry にプッシュ
gcloud builds submit \
  --tag asia-northeast1-docker.pkg.dev/<PROJECT_ID>/ai-chat/app:latest

# 3. Cloud Run にデプロイ
gcloud run deploy ai-chat \
  --image asia-northeast1-docker.pkg.dev/<PROJECT_ID>/ai-chat/app:latest \
  --platform managed \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --set-env-vars "ANTHROPIC_API_KEY=sk-ant-xxx,MONGODB_URI=mongodb+srv://..."
```

#### 環境変数の安全な管理 (推奨)

Secret Manager を使って機密情報を管理することを推奨します。

```bash
# シークレットの作成
echo -n "sk-ant-xxx" | gcloud secrets create ANTHROPIC_API_KEY --data-file=-
echo -n "mongodb+srv://..." | gcloud secrets create MONGODB_URI --data-file=-

# シークレットを参照してデプロイ
gcloud run deploy ai-chat \
  --image ... \
  --set-secrets "ANTHROPIC_API_KEY=ANTHROPIC_API_KEY:latest,MONGODB_URI=MONGODB_URI:latest"
```

### CI/CD (GitHub Actions)

`main` ブランチへの push・PR で自動的に lint → test → build が実行されます。

`.github/workflows/ci.yml` を参照してください。

リポジトリの Secrets に以下を設定してください:

| Secret 名          | 内容                    |
| ------------------ | ----------------------- |
| `ANTHROPIC_API_KEY` | Anthropic API キー      |
| `MONGODB_URI`       | MongoDB 接続 URI        |

---

## プロジェクト構成

```
ai-chat/
├── app/
│   ├── api/
│   │   ├── chat/route.ts         # ストリーミングチャット API
│   │   └── conversations/route.ts # 会話履歴 CRUD API
│   ├── components/
│   │   ├── ChatInput.tsx         # 入力フォーム
│   │   ├── ChatWindow.tsx        # メッセージ一覧
│   │   ├── MessageBubble.tsx     # 個別メッセージ
│   │   └── Toast.tsx             # エラー通知
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                  # メインページ
├── lib/
│   ├── anthropic.ts              # Anthropic クライアント
│   └── mongodb.ts                # MongoDB 接続管理
├── models/
│   └── Conversation.ts           # Mongoose スキーマ
├── public/
│   └── favicon.svg
├── .env.example
├── .github/workflows/ci.yml
├── CLAUDE.md
├── Dockerfile
└── TODO.md
```

---

## ライセンス

MIT
