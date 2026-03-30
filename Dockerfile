# =============================================================================
# Stage 1: deps — 依存パッケージのインストール
# =============================================================================
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# =============================================================================
# Stage 2: builder — アプリのビルド
# =============================================================================
FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# ビルド時は実行しないがモジュール解析のためプレースホルダーを設定
ENV ANTHROPIC_API_KEY=build-placeholder
ENV MONGODB_URI=mongodb://localhost/build-placeholder
ENV NEXT_TELEMETRY_DISABLED=1

RUN npm run build

# =============================================================================
# Stage 3: runner — 本番用軽量イメージ
# =============================================================================
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# Cloud Run は PORT 環境変数でポートを指定する (デフォルト 8080)
ENV PORT=8080
# 全インターフェースでリッスンする (Cloud Run 必須)
ENV HOSTNAME=0.0.0.0

# 非 root ユーザーを作成してセキュリティを強化
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# standalone 出力のみコピー (最小限のファイルセット)
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 8080

# standalone の server.js が PORT / HOSTNAME 環境変数を自動で読む
CMD ["node", "server.js"]
