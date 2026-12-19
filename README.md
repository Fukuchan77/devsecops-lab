# DevSecOps 学習ラボ（DevSecOps入門）

Webアプリケーションセキュリティをローカル環境でハンズオン形式に学ぶための、完全オープンソース・自己完結型の DevSecOps 学習リポジトリです。
Python（FastAPI）バックエンド、TypeScript（React + Zod + Nginx）フロントエンド、意図的に脆弱な比較対象（OWASP Juice Shop）、各種セキュリティスキャナ、および 5 ステージの GitHub Actions CI パイプラインを収録しています。

## 前提条件

- Docker および Docker Compose v2（Rancher Desktop / Docker Desktop 等）
- Python 3.14（`apps/python-api` のローカルテスト・監査用。`scripts/attack_probe.py` は標準ライブラリのみのため Python 3.9+ で動作）
- Node.js 26 Active LTS および npm（`apps/ts-web` のローカルビルド・テスト・監査用）
- `make`（GNU Make）
- （任意）Burp Suite Community Edition（プロキシ経由で HTTP 通信を観察する場合）
- （任意）`pre-commit`（コミット前の Shift-Left チェックを有効化する場合）

## クイックスタート

```bash
# 1. フロントエンドの依存関係ロックファイルを更新（必要に応じて）
make bootstrap

# 2. ラボ環境（python-api / ts-web / juice-shop）をビルドして起動
make up

# 3. 標準ライブラリのみのプローブスクリプトで動作確認
make probe

# 4. ベースラインのセキュリティスキャンを一括実行
make scan-all
```

作業終了後はコンテナとネットワークを削除します。

```bash
make down
```

> **ネットワーク分離について**: すべての公開ポートはループバックアドレス `127.0.0.1` のみにバインドされます。意図的に脆弱な OWASP Juice Shop もローカルホスト以外からはアクセスできません。

## ローカルサービス URL

| サービス | URL | 説明 |
| --- | --- | --- |
| `ts-web` | http://127.0.0.1:3000 | React + TypeScript + Zod SPA（厳格な CSP と `/api/` リバースプロキシ） |
| `python-api` | http://127.0.0.1:8000 | FastAPI バックエンド（OpenAPI: http://127.0.0.1:8000/openapi.json） |
| `juice-shop` | http://127.0.0.1:3001 | 比較用の意図的に脆弱なターゲット（OWASP Juice Shop） |

`scripts/attack_probe.py` は環境変数で接続先やプロキシを切り替えられます。

```bash
LAB_BASE_URL=http://127.0.0.1:3000 BURP_PROXY=http://127.0.0.1:8080 make probe
```

## Makefile コマンド一覧

| ターゲット | 内容 |
| --- | --- |
| `make init` | レポート出力先ディレクトリ `reports/` を作成し、コンテナからの書き込みを許可 |
| `make bootstrap` | `apps/ts-web` の `package-lock.json` を生成・更新 |
| `make up` | `python-api`・`ts-web`・`juice-shop` をビルドしてバックグラウンド起動 |
| `make down` | 起動中のコンテナ・ボリューム・ネットワークを削除 |
| `make probe` | `scripts/attack_probe.py` を実行し、CSP・BOLA 拒否・SQLi 対策を確認 |
| `make scan-secrets` | Gitleaks（`security/.gitleaks.toml`）でリポジトリ内のシークレット漏えいを検査 |
| `make scan-sast` | Semgrep（コミュニティルール + `security/semgrep-rules.yml`）で `apps/` を静的解析し `reports/semgrep.sarif` を出力 |
| `make scan-hadolint` | Hadolint で両アプリケーションの `Dockerfile` を検査 |
| `make scan-trivy` | Trivy で依存関係・設定・シークレットの `HIGH`/`CRITICAL` を検査 |
| `make scan-zap-py` | OWASP ZAP API Scan で `python-api` を検査し `reports/zap-python-api.html` を出力 |
| `make scan-zap-web` | OWASP ZAP Baseline Scan で `ts-web` を検査し `reports/zap-ts-web.html` を出力 |
| `make scan-zap-juice` | OWASP ZAP Baseline Scan で `juice-shop` を検査し `reports/zap-juiceshop.html` を出力 |
| `make scan-all` | 上記ベースライン 6 スキャン（`scan-secrets` / `scan-sast` / `scan-hadolint` / `scan-trivy` / `scan-zap-py` / `scan-zap-web`）を一括実行 |

生成されたレポートは `reports/` に保存され、`.gitignore` により Git 管理対象から除外されます。

## 4 ステップの学習ループ

1. **ベースライン確認（すべて Green）**
   - `make up` → `make probe` → `make scan-all` を実行し、防御が有効な状態とゼロエラーのベースラインを確認します。
   - 各アプリの単体・セキュリティテストも実行します。
     - Python: `cd apps/python-api && ruff check . && pytest -v && pip-audit -r requirements.txt`
     - TypeScript: `cd apps/ts-web && npm ci && npm run lint && npm run build && npm test && npm audit --omit=dev --audit-level=high`
2. **Juice Shop とのスキャナ比較**
   - `make scan-zap-juice` を実行し、`reports/zap-ts-web.html` と `reports/zap-juiceshop.html` を見比べて、CSP・セキュリティヘッダ・入力検証の有無によるアラートの差を観察します。
3. **意図的な脆弱性の注入（Red の体験）**
   - 例: `apps/python-api/app/main.py` の所有者チェックを外して BOLA を再現する、`apps/ts-web/src/App.tsx` に `dangerouslySetInnerHTML` を入れる、`LAB_SECRET_` 接頭辞に 16 文字以上の英数字を続けたダミートークンを配置する、等を行い、Security TDD やスキャナが失敗することを確認します。
4. **修正と再検証（Green への復帰）**
   - テストやスキャン結果から原因を特定して修正し、`pytest` / `vitest` / `make scan-all` が再び通過することを確認します。

## 関連ドキュメント

- [脅威モデル（Phase 2）](docs/threat-model.md) — Mermaid DFD、STRIDE 分析表、認可マトリクス
- [Gitleaks 設定](security/.gitleaks.toml) — カスタムトークン検出ルールと許可リスト
- [Semgrep カスタムルール](security/semgrep-rules.yml) — Python / React / TypeScript 向け 5 ルール
- [CI ワークフロー](.github/workflows/devsecops.yml) — 5 ステージ（Secrets / SAST / Security TDD & SCA / Container & SBOM / DAST）
