# 脅威モデル（Phase 2）

本ドキュメントは DevSecOps 学習ラボ（`ts-web` / `python-api` / ビルド・サプライチェーン）を対象とした脅威モデルです。

## データフロー図（DFD）

```mermaid
flowchart LR
  subgraph Untrusted["信頼境界外（クライアント）"]
    Browser["ブラウザ / Burp Suite / attack_probe.py"]
  end

  subgraph Edge["信頼境界 1: リバースプロキシ / SPA（lab-net）"]
    Web["ts-web (nginx/nginx-unprivileged:8080)\nReact + Zod SPA / 厳格な CSP"]
  end

  subgraph App["信頼境界 2: バックエンド API（lab-net）"]
    API["python-api (FastAPI + Uvicorn:8000)\nX-User 認可 / Pydantic フィルタ"]
  end

  subgraph Data["信頼境界 3: インメモリストア"]
    DB[("SQLite (:memory:)\nnotes テーブル")]
  end

  Browser -- "HTTPS/HTTP (127.0.0.1:3000)\nGET /, /api/*" --> Web
  Web -- "HTTP (内部 DNS)\n/api/* -> http://python-api:8000/*" --> API
  API -- "パラメータ化 SQL\nWHERE owner = ?" --> DB
  Browser -. "直接 API 検証 / OpenAPI (127.0.0.1:8000)" .-> API
```

### 信頼境界の要点

- 公開ポートは `127.0.0.1` のみにバインドし、LAN からのアクセスを遮断する。
- `ts-web` の `/api/` リバースプロキシによって同一オリジン構成とし、API 側で緩い CORS 設定を持たせない。
- `python-api` と `ts-web` はともに非 root・読み取り専用ルートファイルシステム・`cap_drop: [ALL]`・`no-new-privileges` で動作する。

## STRIDE 脅威分析表

| 対象 | STRIDE 区分 | 想定脅威 | 緩和策 | 検証方法 |
| --- | --- | --- | --- | --- |
| `ts-web` | **S** (Spoofing) / **T** (Tampering) | プロフィール更新入力の改ざん・`role` 等の特権フィールド上書き（Mass Assignment） | Zod `z.strictObject` で未知キーを拒否し、`displayName` / `bio` / `websiteUrl` の境界長と文字種を検証 | Vitest（`tests/security.test.tsx`） |
| `ts-web` | **T** (Tampering) / **E** (Elevation of Privilege) | `__proto__`・`constructor`・`prototype` キーによる Prototype Pollution | Zod パース前に独自キー検査を行い、専用エラーメッセージで拒否。`Object.assign` 不使用 | Vitest・Semgrep（`lab-ts-no-unsafe-object-assign-json`） |
| `ts-web` | **T** (Tampering) / **I** (Information Disclosure) | `bio` への HTML/スクリプト注入による XSS、および `javascript:` / `data:` URL 注入 | React 自動エスケープ、`dangerouslySetInnerHTML` 禁止、`isSafeHttpUrl` による `http:`/`https:` 限定、外部 CSS による `'unsafe-inline'` なし CSP（`style-src 'self'`） | Vitest・Biome・Semgrep・OWASP ZAP・`attack_probe.py` |
| `ts-web` | **S** (Spoofing) | 外部リンクからの Reverse Tabnabbing | 外部リンクへ `target="_blank" rel="noopener noreferrer"` を強制付与 | Vitest・Biome（`noBlankTarget`） |
| `ts-web` | **D** (Denial of Service) | 正規表現への長大入力による ReDoS | 線形時間正規表現 `^[a-zA-Z0-9 _-]+$` および入力長上限（`displayName` 40 / `bio` 200 / `websiteUrl` 2048） | Vitest（`< 50 ms` 検証） |
| `python-api` | **S** (Spoofing) | 未認証・未許可ユーザーによる保護エンドポイントへのアクセス | `X-User` ヘッダを許可集合（`alice`, `bob`）に限定し、不一致時は `401` で拒否 | pytest（`tests/test_security.py`） |
| `python-api` | **I** (Information Disclosure) / **E** (Elevation of Privilege) | 他ユーザーの `note_id` を指定する BOLA（Broken Object Level Authorization） | `row["owner"] != current_user` を検証し `403` を返却 | pytest・`attack_probe.py` |
| `python-api` | **I** (Information Disclosure) | 内部カラム `secret_flag` の過剰なレスポンス露出（Excessive Data Exposure） | Pydantic `NoteResponse`（`id`, `owner`, `title` のみ）で明示的にシリアライズ | pytest |
| `python-api` | **T** (Tampering) / **I** (Information Disclosure) | 検索キーワードを用いた SQL インジェクション | プレースホルダ付きパラメータ化クエリと `owner = ?` スコープ強制、Pydantic による `keyword` 長（1..50）検証 | pytest・`attack_probe.py`・Semgrep |
| `python-api` | **I** (Information Disclosure) | ブラウザによるレスポンスの誤解釈・クリックジャッキング・キャッシュ残存 | 全レスポンスに `X-Content-Type-Options: nosniff`・`X-Frame-Options: DENY`・`Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`・`Cache-Control: no-store` を付与 | pytest・OWASP ZAP |
| `python-api` / `ts-web` | **R** (Repudiation) / **T** (Tampering) | リポジトリへの認証情報・トークン誤コミット | Gitleaks（`security/.gitleaks.toml`）による pre-commit・ローカルスキャン・CI 全履歴スキャン | `make scan-secrets`・CI Stage 1 |
| サプライチェーン（OWASP A03） | **T** (Tampering) / **E** (Elevation of Privilege) | 既知の脆弱性を含む依存パッケージ・ベースイメージ・Dockerfile 不備 | 本番/開発依存の分離、マルチステージ・非 root ビルド、`pip-audit`・`npm audit`・Hadolint・Trivy（`vuln`/`misconfig`/`secret`/image）、CycloneDX SBOM 生成 | `make scan-hadolint`・`make scan-trivy`・CI Stage 3/4 |

> **学習用デモ認証の制約**: `X-User` ヘッダは学習目的のモック認証です。本番システムでは OAuth2/OIDC や署名付き JWT などの正式な認証基盤を使用してください。

## 認可マトリクス

| エンドポイント | 未認証（`X-User` なし / 不明） | `alice` | `bob` |
| --- | --- | --- | --- |
| `GET /health` | `200 {"status": "ok"}` | `200 {"status": "ok"}` | `200 {"status": "ok"}` |
| `GET /notes/1`（所有者: `alice`） | `401 Unauthorized` | `200`（`id`, `owner`, `title` のみ） | `403 Forbidden` |
| `GET /notes/2`（所有者: `bob`） | `401 Unauthorized` | `403 Forbidden` | `200`（`id`, `owner`, `title` のみ） |
| `GET /notes/999`（存在しない） | `401 Unauthorized` | `404 Not Found` | `404 Not Found` |
| `POST /notes/search`（有効な `keyword`） | `401 Unauthorized` | `200`（`alice` 所有ノートのみ） | `200`（`bob` 所有ノートのみ） |
| `POST /notes/search`（空 / 51 文字以上） | `401 Unauthorized` | `422 Unprocessable Entity` | `422 Unprocessable Entity` |
