# AI Chat — Makefile
# 使い方: make <ターゲット>
#
# デプロイ関連は以下の変数を必要に応じて上書きしてください。
#   make deploy PROJECT_ID=my-gcp-project
#   make deploy PROJECT_ID=my-gcp-project REGION=us-central1

PROJECT_ID ?= ai-chat-491208
REGION     ?= asia-northeast1
IMAGE      := $(REGION)-docker.pkg.dev/$(PROJECT_ID)/ai-chat/app:latest
SERVICE    := ai-chat

.PHONY: help init dev build start lint test test-coverage \
        docker-build docker-run gcp-login gcp-build deploy deploy-secrets setup-secrets setup-wif

# -----------------------------------------------------------------------
# ヘルプ
# -----------------------------------------------------------------------
help:
	@echo ""
	@echo "Usage: make <target>"
	@echo ""
	@echo "  init            依存パッケージのインストール & .env.local の雛形作成"
	@echo "  dev             開発サーバー起動 (http://localhost:3000)"
	@echo "  build           プロダクションビルド"
	@echo "  start           プロダクションサーバー起動"
	@echo "  lint            ESLint チェック"
	@echo "  test            テスト実行"
	@echo "  test-coverage   カバレッジ付きテスト実行"
	@echo ""
	@echo "  docker-build    Docker イメージをローカルビルド"
	@echo "  docker-run      Docker コンテナをローカル起動 (port 8080)"
	@echo ""
	@echo "  gcp-login       Google Cloud にログイン"
	@echo "  gcp-build       Artifact Registry へイメージをビルド & プッシュ"
	@echo "  deploy          Cloud Run へデプロイ (環境変数は .env.local から読み込み)"
	@echo "  deploy-secrets  Cloud Run へデプロイ (Secret Manager から環境変数を参照)"
	@echo "  setup-secrets   .env.local の値を Google Cloud Secret Manager に登録"
	@echo "  setup-wif       GitHub Actions 用 Workload Identity Federation を設定"
	@echo ""
	@echo "  Variables:"
	@echo "    PROJECT_ID=$(PROJECT_ID)"
	@echo "    REGION=$(REGION)"
	@echo ""

# -----------------------------------------------------------------------
# 初期化
# -----------------------------------------------------------------------
init:
	npm ci
	@if [ ! -f .env.local ]; then \
		cp .env.example .env.local; \
		echo "✅ .env.local を作成しました。実際の値を設定してください。"; \
	else \
		echo "ℹ️  .env.local はすでに存在します。"; \
	fi

# -----------------------------------------------------------------------
# 開発
# -----------------------------------------------------------------------
dev:
	npm run dev

build:
	npm run build

start:
	npm run start

lint:
	npm run lint

test:
	npm run test -- --run

test-coverage:
	npm run test:coverage

# -----------------------------------------------------------------------
# Docker (ローカル動作確認)
# -----------------------------------------------------------------------
docker-build:
	docker build -t $(SERVICE) .

docker-run:
	docker run --rm -p 8080:8080 --env-file .env.local $(SERVICE)

# -----------------------------------------------------------------------
# Google Cloud Run デプロイ
# -----------------------------------------------------------------------
gcp-login:
	gcloud auth login
	gcloud config set project $(PROJECT_ID)

gcp-build:
	gcloud builds submit --tag $(IMAGE)

# .env.local の値を直接 Cloud Run の環境変数として渡してデプロイ
deploy: gcp-build
	gcloud run deploy $(SERVICE) \
		--image $(IMAGE) \
		--platform managed \
		--region $(REGION) \
		--allow-unauthenticated \
		--set-env-vars "ANTHROPIC_API_KEY=$$(grep '^ANTHROPIC_API_KEY=' .env.local | cut -d= -f2-),MONGODB_URI=$$(grep '^MONGODB_URI=' .env.local | cut -d= -f2-)"

# .env.local の値を Secret Manager に登録する
# 既存のシークレットがあれば新バージョンを追加、なければ新規作成する
setup-secrets:
	@if [ ! -f .env.local ]; then echo "❌ .env.local が見つかりません。"; exit 1; fi
	@echo "Secret Manager にシークレットを登録します (PROJECT_ID=$(PROJECT_ID))..."
	@grep -v '^#' .env.local | grep -v '^[[:space:]]*$$' | while IFS='=' read -r key value; do \
		rest="$${value}"; \
		echo "  → $$key"; \
		if gcloud secrets describe "$$key" --project=$(PROJECT_ID) > /dev/null 2>&1; then \
			printf '%s' "$$rest" | gcloud secrets versions add "$$key" --project=$(PROJECT_ID) --data-file=-; \
		else \
			printf '%s' "$$rest" | gcloud secrets create "$$key" --project=$(PROJECT_ID) --data-file=-; \
		fi; \
	done
	@echo "✅ 完了しました。"

# GitHub Actions 用 Workload Identity Federation のセットアップ
# 使い方: make setup-wif PROJECT_ID=ai-chat-491208 GITHUB_REPO=your-org/your-repo
GITHUB_REPO ?= your-github-org/your-repo
setup-wif:
	@echo "=== GitHub Actions 用 Workload Identity Federation をセットアップします ==="
	@echo "PROJECT_ID=$(PROJECT_ID)  GITHUB_REPO=$(GITHUB_REPO)"
	@echo ""
	@echo "--- (1) サービスアカウントの作成 ---"
	gcloud iam service-accounts create github-actions \
		--project=$(PROJECT_ID) \
		--display-name="GitHub Actions"
	@echo ""
	@echo "--- (2) 必要なロールを付与 ---"
	gcloud projects add-iam-policy-binding $(PROJECT_ID) \
		--member="serviceAccount:github-actions@$(PROJECT_ID).iam.gserviceaccount.com" \
		--role="roles/run.admin"
	gcloud projects add-iam-policy-binding $(PROJECT_ID) \
		--member="serviceAccount:github-actions@$(PROJECT_ID).iam.gserviceaccount.com" \
		--role="roles/artifactregistry.writer"
	gcloud projects add-iam-policy-binding $(PROJECT_ID) \
		--member="serviceAccount:github-actions@$(PROJECT_ID).iam.gserviceaccount.com" \
		--role="roles/secretmanager.secretAccessor"
	gcloud iam service-accounts add-iam-policy-binding \
		$$(gcloud projects describe $(PROJECT_ID) --format='value(projectNumber)')-compute@developer.gserviceaccount.com \
		--project=$(PROJECT_ID) \
		--member="serviceAccount:github-actions@$(PROJECT_ID).iam.gserviceaccount.com" \
		--role="roles/iam.serviceAccountUser"
	@echo ""
	@echo "--- (3) Workload Identity Pool の作成 ---"
	gcloud iam workload-identity-pools create github \
		--project=$(PROJECT_ID) \
		--location=global \
		--display-name="GitHub Actions Pool"
	@echo ""
	@echo "--- (4) Workload Identity Provider の作成 ---"
	gcloud iam workload-identity-pools providers create-oidc github-provider \
		--project=$(PROJECT_ID) \
		--location=global \
		--workload-identity-pool=github \
		--display-name="GitHub Provider" \
		--attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
		--issuer-uri="https://token.actions.githubusercontent.com" \
		--attribute-condition="assertion.repository=='$(GITHUB_REPO)'"
	@echo ""
	@echo "--- (5) サービスアカウントと GitHub リポジトリのバインド ---"
	gcloud iam service-accounts add-iam-policy-binding \
		github-actions@$(PROJECT_ID).iam.gserviceaccount.com \
		--project=$(PROJECT_ID) \
		--role="roles/iam.workloadIdentityUser" \
		--member="principalSet://iam.googleapis.com/$$(gcloud iam workload-identity-pools describe github --project=$(PROJECT_ID) --location=global --format='value(name)')/attribute.repository/$(GITHUB_REPO)"
	@echo ""
	@echo "=== 完了! GitHub Secrets に以下を登録してください ==="
	@echo ""
	@echo "WIF_PROVIDER:"
	@gcloud iam workload-identity-pools providers describe github-provider \
		--project=$(PROJECT_ID) \
		--location=global \
		--workload-identity-pool=github \
		--format="value(name)"
	@echo ""
	@echo "WIF_SERVICE_ACCOUNT:"
	@echo "github-actions@$(PROJECT_ID).iam.gserviceaccount.com"

# Secret Manager のシークレットを参照してデプロイ (推奨)
deploy-secrets: gcp-build
	gcloud run deploy $(SERVICE) \
		--image $(IMAGE) \
		--platform managed \
		--region $(REGION) \
		--allow-unauthenticated \
		--min-instances=0 \
		--set-secrets "ANTHROPIC_API_KEY=ANTHROPIC_API_KEY:latest,MONGODB_URI=MONGODB_URI:latest"
