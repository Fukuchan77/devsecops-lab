# ローカル完結型 DevSecOps 学習テンプレート構成ガイド

**Python（FastAPI）バックエンド API**、**TypeScript（React + Zod）フロントエンド SPA**、そして **OWASP Juice Shop** を対象に、**「通信・攻撃体験（Phase 1）→ 脅威モデリングと設計（Phase 2）→ セキュア実装と Security TDD（Phase 3）→ 5層 DevSecOps 自動化（Phase 4）」** をローカルコンテナ環境と GitHub Actions の両方で一貫して実践するための学習リポジトリ構成ガイドです。

---

## 0. 学習ロードマップ × 教材 × リポジトリ対応表

4つの学習フェーズと7つの教材を、本リポジトリ内の成果物・コマンドと対応づけて進めます。

| Phase | 主な使用教材 | このリポジトリでの実践対象 |
| --- | --- | --- |
| **Phase 1: Webセキュリティの基礎** | IPA「安全なウェブサイトの作り方」、徳丸本（1〜4章）、PortSwigger（Apprentice）、OWASP Juice Shop（★1〜★2）、『サイバーセキュリティプログラミング 第2版』 | `docker compose up -d` で SPA＋API＋Juice Shop を起動し、`scripts/attack_probe.py` と Burp Suite で生 HTTP 通信を観察・改ざんする |
| **Phase 2: 設計思考 × セキュリティ** | OWASP Top 10:2025、OWASP API Security Top 10、徳丸本（要件・認可・SOP/CORS/CSP）、OWASP Cheat Sheet Series、PortSwigger（Access control / API） | `docs/threat-model.md` に DFD・STRIDE・認可マトリクスを整理し、Nginx リバースプロキシによる同一オリジン化と CSP 設計へ落とし込む |
| **Phase 3: Python / TS セキュアコーディング** | OWASP Juice Shop（Coding Challenges）、OWASP Cheat Sheet Series、PortSwigger（Practitioner）、『サイバーセキュリティプログラミング 第2版』 | `apps/python-api`（BOLA / SQLi / 過剰データ露出）と `apps/ts-web`（React + Zod による DOM XSS / `javascript:` URL / Prototype Pollution 防御）で Security TDD を回す |
| **Phase 4: DevSecOps パイプライン** | OWASP Top 10:2025 A03（サプライチェーン）ほか全教材の統合 | Pre-commit（Gitleaks / Ruff / Biome）→ Semgrep（カスタムルール）→ SCA/SBOM → Hadolint/Trivy → OWASP ZAP（API & Baseline）を自動化する |

---

## 1. ディレクトリ構成と設計方針

```text
devsecops-lab/
├── .github/
│   └── workflows/
│       └── devsecops.yml           # 5層構造の DevSecOps CI パイプライン
├── .pre-commit-config.yaml         # ローカル Shift-Left（Gitleaks / Ruff / Biome）
├── docker-compose.yml              # 閉域ラボ（SPA + API + Juice Shop）＋スキャナー
├── Makefile                        # 初回構築・起動・テスト・各種スキャンを1コマンド化
├── docs/
│   └── threat-model.md             # Phase 2 演習: DFD / STRIDE / 認可マトリクス
├── scripts/
│   └── attack_probe.py             # Phase 1/3 演習: 生HTTP観察＆Burp連携プローブ
├── reports/                        # ZAP / Trivy / Semgrep / SBOM 出力先（.gitignore対象）
├── security/
│   ├── .gitleaks.toml              # Gitleaks ルール・許可リスト
│   └── semgrep-rules.yml           # 設計規約をコード化したカスタム SAST ルール
└── apps/
    ├── python-api/                 # バックエンド API（FastAPI + Pydantic）
    │   ├── Dockerfile              # マルチステージ・非rootハードニング済
    │   ├── pyproject.toml          # Ruff（セキュリティルール S）＆ pytest 設定
    │   ├── requirements.txt        # 本番依存関係（コンテナ＆SBOM最小化）
    │   ├── requirements-dev.txt    # テスト・静的解析専用依存
    │   ├── app/
    │   │   └── main.py             # FastAPI ミニAPI（OpenAPI自動生成）
    │   └── tests/
    │       └── test_security.py    # Security TDD（BOLA / SQLi / ヘッダ検証）
    └── ts-web/                     # フロントエンド SPA（React + TypeScript + Zod）
        ├── Dockerfile              # マルチステージ（Vite build → nginx-unprivileged）
        ├── nginx.conf              # 厳格CSP・ヘッダ設定・/api/ リバースプロキシ
        ├── biome.json              # Biome（noDangerouslySetInnerHtml 等を有効化）
        ├── package.json            # React / Zod / Vite / Vitest / Testing Library
        ├── tsconfig.json
        ├── vite.config.ts          # Vite ＆ Vitest（jsdom）設定
        ├── index.html
        ├── src/
        │   ├── main.tsx
        │   ├── App.tsx             # React UI（安全エスケープ・URL検証・API連携）
        │   └── security/
        │       └── schemas.ts      # Zod 境界スキーマ（XSS URL / Prototype Pollution防御）
        └── tests/
            ├── setup.ts
            └── security.test.tsx   # Security TDD（DOM XSS / Mass Assignment / Tabnabbing）
```

### 安全・実践的な設計ポイント
1. **SPA（React + Zod）＋ API（FastAPI）の現実的な分離構成**: `ts-web` の Nginx が静的配信と `/api/` リバースプロキシを担うことで、同一オリジン設計・厳格な CSP・フロントエンド境界の Zod 検証・バックエンド認可（BOLA 対策）を一貫して学べます。
2. **LAN への誤公開を構造的に防止**: すべてのポート公開を `127.0.0.1` に限定し、脆弱アプリ（特に OWASP Juice Shop）が同一ネットワーク上の他端末からアクセスできないようにします。
3. **完全 OSS 実行（SaaS トークン不要）**: Gitleaks / Semgrep / Hadolint / Trivy / OWASP ZAP はすべてローカルコンテナと GitHub Actions で完結します。
4. **本番コンテナと SBOM の最小化**: Python は本番依存と開発依存を分離し、React はマルチステージビルドで Node.js を本番イメージから除外した `nginx-unprivileged`（非 root）で配信します。

---

## 2. Phase 1・2 演習用テンプレート

### `docs/threat-model.md`（Phase 2: 設計演習）

```markdown
# Threat Model: DevSecOps Learning SPA + API

## 1. データフロー図（DFD）
```mermaid
flowchart LR
  User[Browser / Burp Suite] -->|HTTP :3000| SPA[ts-web: React + Nginx]
  SPA -->|Static Assets + Strict CSP| User
  SPA -->|Reverse Proxy /api/*| API[python-api: FastAPI]
  API -->|Parameterized SQL| DB[(SQLite in-memory)]
```

## 2. STRIDE 脅威分析（抜粋）
| 対象 | 脅威カテゴリ | 想定攻撃シナリオ | 対策と検証手段 |
| --- | --- | --- | --- |
| `ts-web` | Tampering / XSS | プロフィールURLに `javascript:alert(1)` や HTML タグを注入 | React 自動エスケープ + Zod URL スキーム検証 + CSP（Vitest / Biome / Semgrep） |
| `ts-web` | Elevation of Privilege | JSON に `role` や `__proto__` を混ぜて送信 | Zod `.strict()` + 明示的フィールド代入（Vitest） |
| `python-api` | Information Disclosure | 他人の `note_id` を指定してデータ閲覧（BOLA） | 所有者一致チェック `row["owner"] == current_user`（pytest） |
| `python-api` | Tampering (SQLi) | 検索キーワードに `' OR '1'='1` を混入 | SQLite バインドパラメータ徹底（pytest / Semgrep） |
| 全体 | Supply Chain (A03) | 脆弱な OSS 依存や root 実行コンテナの混入 | Trivy / pip-audit / npm audit / Hadolint / CycloneDX SBOM |

## 3. 認可マトリクス（Role × Resource）
| Resource / Action | 未認証 | 一般ユーザー（alice / bob） |
| --- | --- | --- |
| `GET /health` | 許可 | 許可 |
| `GET /notes/{id}` | 401 | `owner == current_user` のみ 200（他人は 403） |
| `POST /notes/search` | 401 | 自身所有のノートのみ検索可 |
```

### `scripts/attack_probe.py`（Phase 1/3: 生 HTTP 観察・Burp Suite 連携）

『サイバーセキュリティプログラミング 第2版』のアプローチにならい、Python 標準ライブラリのみで生リクエスト送信や Burp Suite（`127.0.0.1:8080`）経由の観察を行うスクリプトです。

```python
"""生HTTPリクエスト送信＆Burp Suite経由の挙動観察スクリプト（学習・ローカル検証専用）"""

import json
import os
import urllib.error
import urllib.request

BASE_URL = os.getenv("LAB_BASE_URL", "http://127.0.0.1:3000")
BURP_PROXY = os.getenv("BURP_PROXY")  # 例: BURP_PROXY=http://127.0.0.1:8080


def build_opener():
    if BURP_PROXY:
        proxy_handler = urllib.request.ProxyHandler({"http": BURP_PROXY, "https": BURP_PROXY})
        return urllib.request.build_opener(proxy_handler)
    return urllib.request.build_opener()


def probe(method: str, path: str, headers: dict[str, str] | None = None, body: dict | None = None):
    opener = build_opener()
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req_headers = {"Content-Type": "application/json", **(headers or {})}
    req = urllib.request.Request(f"{BASE_URL}{path}", data=data, headers=req_headers, method=method)

    try:
        with opener.open(req, timeout=5) as res:
            print(f"[{method} {path}] -> {res.status}")
            print("  CSP:", res.headers.get("Content-Security-Policy"))
            print("  Body:", res.read().decode("utf-8")[:200])
    except urllib.error.HTTPError as err:
        print(f"[{method} {path}] -> {err.code} {err.reason}")
        print("  Body:", err.read().decode("utf-8")[:200])


if __name__ == "__main__":
    print("=== 1. SPA トップページのセキュリティヘッダ確認 ===")
    probe("GET", "/")
    print("\n=== 2. リバースプロキシ経由の BOLA 検証（alice が bob のノート id=2 へアクセス） ===")
    probe("GET", "/api/notes/2", headers={"X-User": "alice"})
    print("\n=== 3. SQLi ペイロード検証 ===")
    probe("POST", "/api/notes/search", headers={"X-User": "alice"}, body={"keyword": "' OR '1'='1"})
```

---

## 3. ローカル完結型 `docker-compose.yml`

通常起動（`docker compose up -d`）では検証対象アプリのみが立ち上がり、`--profile scan` を付けた時だけ各スキャナーを隔離ネットワーク（`lab-net`）上で実行します。

```yaml
# docker-compose.yml
services:
  # ==========================================
  # 学習用アプリケーション（常時起動ターゲット）
  # ==========================================
  python-api:
    build:
      context: ./apps/python-api
      dockerfile: Dockerfile
    container_name: lab-python-api
    ports:
      - "127.0.0.1:8000:8000"
    networks:
      - lab-net
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"]
      interval: 5s
      timeout: 3s
      retries: 10

  ts-web:
    build:
      context: ./apps/ts-web
      dockerfile: Dockerfile
    container_name: lab-ts-web
    ports:
      - "127.0.0.1:3000:8080"
    networks:
      - lab-net
    depends_on:
      python-api:
        condition: service_healthy
    read_only: true
    tmpfs:
      - /tmp
      - /var/cache/nginx
      - /var/run
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://127.0.0.1:8080/health"]
      interval: 5s
      timeout: 3s
      retries: 10

  # 既知脆弱性の比較・スキャナー発火テスト用被検体
  juice-shop:
    image: bkimminich/juice-shop:latest
    container_name: lab-juice-shop
    ports:
      - "127.0.0.1:3001:3000"
    networks:
      - lab-net
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3000').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
      interval: 10s
      timeout: 5s
      retries: 15

  # ==========================================
  # セキュリティスキャナー（profiles: ["scan"]）
  # ==========================================
  gitleaks:
    image: zricethezav/gitleaks:latest
    profiles: ["scan"]
    volumes:
      - .:/repo:ro
    working_dir: /repo
    command: ["detect", "--source=/repo", "--config=/repo/security/.gitleaks.toml", "--verbose"]

  semgrep:
    image: semgrep/semgrep:latest
    profiles: ["scan"]
    volumes:
      - .:/src:ro
      - ./reports:/reports:rw
    working_dir: /src
    command:
      [
        "semgrep", "scan",
        "--config", "p/python",
        "--config", "p/typescript",
        "--config", "p/react",
        "--config", "p/owasp-top-ten",
        "--config", "/src/security/semgrep-rules.yml",
        "--sarif", "--output", "/reports/semgrep.sarif",
        "/src/apps"
      ]

  hadolint:
    image: hadolint/hadolint:latest-alpine
    profiles: ["scan"]
    volumes:
      - .:/repo:ro
    working_dir: /repo
    command: ["sh", "-c", "hadolint apps/python-api/Dockerfile apps/ts-web/Dockerfile"]

  trivy-fs:
    image: aquasec/trivy:latest
    profiles: ["scan"]
    volumes:
      - .:/repo:ro
      - ./reports:/reports:rw
    command:
      [
        "fs",
        "--scanners", "vuln,misconfig,secret",
        "--severity", "HIGH,CRITICAL",
        "--format", "table",
        "/repo"
      ]

  # OWASP ZAP: Python API（OpenAPI仕様書を用いた API Scan）
  zap-python:
    image: ghcr.io/zaproxy/zaproxy:stable
    profiles: ["scan"]
    networks:
      - lab-net
    volumes:
      - ./reports:/zap/wrk:rw
    depends_on:
      python-api:
        condition: service_healthy
    command:
      [
        "zap-api-scan.py",
        "-t", "http://python-api:8000/openapi.json",
        "-f", "openapi",
        "-r", "zap-python-api.html",
        "-I"
      ]

  # OWASP ZAP: React SPA（Baseline Scan：CSP・ヘッダ・DOM配信チェック）
  zap-web:
    image: ghcr.io/zaproxy/zaproxy:stable
    profiles: ["scan"]
    networks:
      - lab-net
    volumes:
      - ./reports:/zap/wrk:rw
    depends_on:
      ts-web:
        condition: service_healthy
    command:
      [
        "zap-baseline.py",
        "-t", "http://ts-web:8080",
        "-r", "zap-ts-web.html",
        "-I"
      ]

  # OWASP ZAP: Juice Shop（アラート発火確認用）
  zap-juiceshop:
    image: ghcr.io/zaproxy/zaproxy:stable
    profiles: ["scan"]
    networks:
      - lab-net
    volumes:
      - ./reports:/zap/wrk:rw
    depends_on:
      juice-shop:
        condition: service_healthy
    command:
      [
        "zap-baseline.py",
        "-t", "http://juice-shop:3000",
        "-r", "zap-juiceshop.html",
        "-I"
      ]

networks:
  lab-net:
    driver: bridge
```

> **Note:** ZAP の `-I` オプションは警告（WARN）で終了コードを非0にしない設定です。運用フェーズで警告も CI ブロック対象にする場合は `-I` を外してください。

---

## 4. Python（FastAPI）バックエンド API

### `apps/python-api/requirements.txt`（本番依存のみ）

```text
fastapi==0.115.6
uvicorn==0.34.0
pydantic==2.10.4
```

### `apps/python-api/requirements-dev.txt`（テスト・静的解析専用）

```text
-r requirements.txt
pytest==8.3.4
httpx==0.28.1
ruff==0.8.4
pip-audit==2.7.3
```

### `apps/python-api/pyproject.toml`

```toml
[tool.ruff]
target-version = "py313"
line-length = 100

[tool.ruff.lint]
# S: flake8-bandit（Pythonセキュリティ静的解析ルール）を有効化
select = ["E", "F", "S", "B"]

[tool.ruff.lint.per-file-ignores]
# テストコード内の assert (S101) は許可
"tests/*" = ["S101"]

[tool.pytest.ini_options]
pythonpath = ["."]
```

### `apps/python-api/app/main.py`

```python
import sqlite3
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Response, status
from pydantic import BaseModel, Field

app = FastAPI(title="DevSecOps Learning Python API", version="1.0.0")

# 学習用のインメモリSQLite初期化（コンテナの read_only: true でも動作）
conn = sqlite3.connect(":memory:", check_same_thread=False)
conn.row_factory = sqlite3.Row
conn.execute(
    "CREATE TABLE notes (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, secret_flag TEXT)"
)
conn.executemany(
    "INSERT INTO notes (id, owner, title, secret_flag) VALUES (?, ?, ?, ?)",
    [
        (1, "alice", "Alice's Public Note", "INTERNAL_ONLY_A"),
        (2, "bob", "Bob's Confidential Note", "INTERNAL_ONLY_B"),
    ],
)
conn.commit()


# セキュリティレスポンスヘッダ付与（ZAP API Scan 対策）
@app.middleware("http")
async def add_security_headers(request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    response.headers["Cache-Control"] = "no-store"
    return response


# 出力用モデルを分離（secret_flag の過剰データ露出を防止）
class NoteResponse(BaseModel):
    id: int
    owner: str
    title: str


class NoteSearchQuery(BaseModel):
    keyword: str = Field(min_length=1, max_length=50)


# 簡易認証モック（実務では署名付きJWT/セッション検証に置換）
def get_current_user(x_user: Annotated[str | None, Header()] = None) -> str:
    if x_user not in {"alice", "bob"}:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Unauthorized")
    return x_user


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/notes/{note_id}", response_model=NoteResponse)
def get_note(note_id: int, current_user: Annotated[str, Depends(get_current_user)]):
    row = conn.execute(
        "SELECT id, owner, title, secret_flag FROM notes WHERE id = ?",
        (note_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Note not found")

    # 【Phase 2〜3 演習ポイント: BOLA (Broken Object Level Authorization)】
    # この if 文を削除すると、alice が bob のノート(id=2)を閲覧できてしまう
    if row["owner"] != current_user:
        raise HTTPException(status_code=403, detail="Forbidden")

    return dict(row)


@app.post("/notes/search", response_model=list[NoteResponse])
def search_notes(query: NoteSearchQuery, current_user: Annotated[str, Depends(get_current_user)]):
    # 【Phase 3 演習ポイント: SQLインジェクション】
    # NG例: f"SELECT ... WHERE title LIKE '%{query.keyword}%'"
    rows = conn.execute(
        "SELECT id, owner, title FROM notes WHERE owner = ? AND title LIKE ?",
        (current_user, f"%{query.keyword}%"),
    ).fetchall()
    return [dict(r) for r in rows]
```

### `apps/python-api/tests/test_security.py`（Security TDD）

```python
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_bola_is_blocked():
    """alice が bob 所有のノート(id=2)にアクセスできないこと（BOLA対策）"""
    res = client.get("/notes/2", headers={"X-User": "alice"})
    assert res.status_code == 403


def test_excessive_data_exposure_is_prevented():
    """内部フィールド secret_flag がレスポンスに含まれないこと"""
    res = client.get("/notes/1", headers={"X-User": "alice"})
    assert res.status_code == 200
    assert "secret_flag" not in res.json()


def test_sqli_payload_cannot_leak_other_users_notes():
    """SQLインジェクション用ペイロードで他ユーザーのノートが取得できないこと"""
    payload = {"keyword": "' OR '1'='1"}
    res = client.post("/notes/search", json=payload, headers={"X-User": "alice"})
    assert res.status_code == 200
    assert res.json() == []


def test_security_headers_present():
    """基本セキュリティヘッダが付与されていること"""
    res = client.get("/health")
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
```

### `apps/python-api/Dockerfile`（ハードニング済・Hadolint 準拠）

```dockerfile
# Stage 1: Builder
FROM python:3.13-slim AS builder
WORKDIR /build
COPY requirements.txt .
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt

# Stage 2: Runtime（本番依存のみ・非root実行）
FROM python:3.13-slim
WORKDIR /app

RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin appuser

COPY --from=builder /wheels /wheels
RUN pip install --no-cache-dir /wheels/* && rm -rf /wheels

COPY --chown=appuser:appuser app ./app

USER appuser
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 5. TypeScript（React + Zod）フロントエンド SPA

Phase 3 の重点テーマである **XSS 回避（`dangerouslySetInnerHTML` 禁止・`javascript:` スキーム検証）**、**Zod による実行時境界防御（Mass Assignment / Prototype Pollution 防止）**、**ReDoS を避ける正規表現**、そして **Nginx による厳格な CSP 配信** を実践する構成です。

### `apps/ts-web/package.json`

```json
{
  "name": "ts-react-security-lab",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "lint": "biome check src tests",
    "test": "vitest run"
  },
  "dependencies": {
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^3.24.1"
  },
  "devDependencies": {
    "@biomejs/biome": "^1.9.4",
    "@testing-library/jest-dom": "^6.6.3",
    "@testing-library/react": "^16.1.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.3.4",
    "jsdom": "^25.0.1",
    "typescript": "^5.7.2",
    "vite": "^6.0.6",
    "vitest": "^2.1.8"
  }
}
```

### `apps/ts-web/biome.json`

```json
{
  "$schema": "https://biomejs.dev/schemas/1.9.4/schema.json",
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "security": {
        "noDangerouslySetInnerHtml": "error",
        "noDangerouslySetInnerHtmlWithChildren": "error",
        "noBlankTarget": "error"
      }
    }
  }
}
```

### `apps/ts-web/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "types": ["vitest/globals", "@testing-library/jest-dom"]
  },
  "include": ["src", "tests", "vite.config.ts"]
}
```

### `apps/ts-web/vite.config.ts`

```typescript
/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: "./tests/setup.ts",
  },
});
```

### `apps/ts-web/index.html`

```html
<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DevSecOps Learning React + Zod Lab</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

### `apps/ts-web/src/security/schemas.ts`

```typescript
import { z } from "zod";

/**
 * 【Phase 3 演習ポイント: javascript: / data: スキームによる DOM XSS 防止】
 * http: / https: 以外のプロトコル（javascript:alert(1) 等）を実行時に拒否する
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const SafeHttpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeHttpUrl, {
    message: "URL は http:// または https:// 形式のみ許可されています。",
  });

/**
 * 【Phase 3 演習ポイント: Mass Assignment / Prototype Pollution / ReDoS 防止】
 * - 危険なネスト量指定子を含まない線形時間の正規表現を使用（ReDoS 防止）
 * - .strict() により未定義キー（role, isAdmin, __proto__ 等）を即時拒否
 */
export const ProfileUpdateSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1, "表示名は必須です。")
      .max(40, "表示名は40文字以内で入力してください。")
      .regex(/^[a-zA-Z0-9 _-]+$/, "使用できない文字が含まれています。"),
    bio: z.string().max(200, "自己紹介は200文字以内で入力してください。").default(""),
    websiteUrl: z.union([z.literal(""), SafeHttpUrlSchema]).default(""),
  })
  .strict();

export type ProfileUpdateInput = z.infer<typeof ProfileUpdateSchema>;

export interface UserProfile {
  id: string;
  displayName: string;
  bio: string;
  websiteUrl: string;
  role: "user" | "admin";
}

/**
 * API レスポンスの実行時スキーマ検証（バックエンド改ざん・型不整合の境界防御）
 */
export const NoteResponseSchema = z.object({
  id: z.number().int().positive(),
  owner: z.string().min(1),
  title: z.string().min(1),
});

export type NoteResponse = z.infer<typeof NoteResponseSchema>;

/**
 * 安全な状態更新関数（Object.assign(current, rawInput) を禁止し許可プロパティのみ反映）
 */
export function applyProfileUpdate(
  current: UserProfile,
  rawInput: unknown,
): { ok: true; profile: UserProfile } | { ok: false; error: string } {
  if (
    typeof rawInput === "object" &&
    rawInput !== null &&
    Object.keys(rawInput).some((key) => key === "__proto__" || key === "constructor" || key === "prototype")
  ) {
    return { ok: false, error: "不正なプロパティキーが検出されました。" };
  }

  const parsed = ProfileUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "入力形式が不正です。",
    };
  }

  return {
    ok: true,
    profile: {
      ...current,
      displayName: parsed.data.displayName,
      bio: parsed.data.bio,
      websiteUrl: parsed.data.websiteUrl,
    },
  };
}
```

### `apps/ts-web/src/App.tsx`

```tsx
import { type FormEvent, useState } from "react";
import {
  type NoteResponse,
  NoteResponseSchema,
  type UserProfile,
  applyProfileUpdate,
  isSafeHttpUrl,
} from "./security/schemas";

const INITIAL_PROFILE: UserProfile = {
  id: "u1",
  displayName: "Alice",
  bio: "DevSecOps Learner",
  websiteUrl: "https://owasp.org",
  role: "user",
};

export function App() {
  const [profile, setProfile] = useState<UserProfile>(INITIAL_PROFILE);
  const [displayName, setDisplayName] = useState(INITIAL_PROFILE.displayName);
  const [bio, setBio] = useState(INITIAL_PROFILE.bio);
  const [websiteUrl, setWebsiteUrl] = useState(INITIAL_PROFILE.websiteUrl);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<NoteResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = applyProfileUpdate(profile, { displayName, bio, websiteUrl });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setProfile(result.profile);
  };

  const fetchMyNote = async () => {
    setApiError(null);
    try {
      const res = await fetch("/api/notes/1", {
        headers: { "X-User": "alice" },
      });
      if (!res.ok) {
        setApiError(`API エラー (${res.status})`);
        return;
      }
      const raw: unknown = await res.json();
      const parsed = NoteResponseSchema.safeParse(raw);
      if (!parsed.success) {
        setApiError("API レスポンス形式が不正です。");
        return;
      }
      setNote(parsed.data);
    } catch {
      setApiError("API への接続に失敗しました。");
    }
  };

  const safeHref = isSafeHttpUrl(profile.websiteUrl) ? profile.websiteUrl : undefined;

  return (
    <main style={{ maxWidth: 640, margin: "2rem auto", fontFamily: "sans-serif" }}>
      <h1>DevSecOps Security Lab (React + Zod)</h1>

      <section aria-label="プロフィール表示">
        <h2>{profile.displayName}</h2>
        {/* React の標準テキスト出力を使用（dangerouslySetInnerHTML は禁止） */}
        <p data-testid="profile-bio">{profile.bio}</p>
        <p data-testid="profile-role">Role: {profile.role}</p>
        {safeHref && (
          <a href={safeHref} target="_blank" rel="noopener noreferrer">
            Website
          </a>
        )}
      </section>

      <hr />

      <form onSubmit={handleSubmit} aria-label="プロフィール編集">
        <div>
          <label htmlFor="displayName">Display Name</label>
          <input
            id="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="bio">Bio</label>
          <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} />
        </div>
        <div>
          <label htmlFor="websiteUrl">Website URL</label>
          <input
            id="websiteUrl"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <button type="submit">Update Profile</button>
      </form>

      <hr />

      <section aria-label="FastAPI連携確認">
        <button type="button" onClick={fetchMyNote}>
          Load Alice&apos;s Note (/api/notes/1)
        </button>
        {apiError && <p role="alert">{apiError}</p>}
        {note && (
          <p data-testid="api-note">
            #{note.id} [{note.owner}] {note.title}
          </p>
        )}
      </section>
    </main>
  );
}

export default App;
```

### `apps/ts-web/src/main.tsx`

```tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
```

### `apps/ts-web/tests/setup.ts`

```typescript
import "@testing-library/jest-dom/vitest";
```

### `apps/ts-web/tests/security.test.tsx`（Security TDD）

```tsx
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../src/App";
import { type UserProfile, applyProfileUpdate } from "../src/security/schemas";

const baseProfile: UserProfile = {
  id: "u1",
  displayName: "Alice",
  bio: "Learner",
  websiteUrl: "https://owasp.org",
  role: "user",
};

describe("React + Zod Security Tests", () => {
  it("javascript: スキーム URL を拒否し DOM XSS リンクを描画しないこと", () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText("Website URL"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));

    expect(screen.getByRole("alert")).toHaveTextContent("http:// または https://");
    const link = screen.getByRole("link", { name: "Website" });
    expect(link).toHaveAttribute("href", "https://owasp.org");
  });

  it("HTML/スクリプトタグ文字列が自動エスケープされ DOM 要素として解釈されないこと", () => {
    const { container } = render(<App />);
    const xssPayload = '<img src="x" onerror="alert(1)" />';

    fireEvent.change(screen.getByLabelText("Bio"), {
      target: { value: xssPayload },
    });
    fireEvent.click(screen.getByRole("button", { name: "Update Profile" }));

    expect(screen.getByTestId("profile-bio")).toHaveTextContent(xssPayload);
    expect(container.querySelector("img")).toBeNull();
  });

  it("外部リンクに Reverse Tabnabbing 対策（noopener noreferrer）が付与されていること", () => {
    render(<App />);
    const link = screen.getByRole("link", { name: "Website" });
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("Mass Assignment（role 改ざん）を Zod .strict() で拒否すること", () => {
    const result = applyProfileUpdate(baseProfile, {
      displayName: "Alice",
      bio: "Updated",
      websiteUrl: "",
      role: "admin",
    });

    expect(result.ok).toBe(false);
  });

  it("Prototype Pollution 用 JSON を拒否し Object.prototype が汚染されないこと", () => {
    const maliciousPayload: unknown = JSON.parse(
      '{"displayName":"Alice","bio":"","websiteUrl":"","__proto__":{"polluted":true}}',
    );
    const result = applyProfileUpdate(baseProfile, maliciousPayload);

    expect(result.ok).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
```

### `apps/ts-web/nginx.conf`（CSP・ヘッダ保護・同一オリジン `/api/` プロキシ）

```nginx
server {
    listen 8080;
    server_name _;
    server_tokens off;

    root /usr/share/nginx/html;
    index index.html;

    # セキュリティヘッダ（ZAP Baseline Scan / OWASP Cheat Sheet 準拠）
    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "no-referrer" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;

    # Docker 内部 DNS による遅延解決（API 起動前でも Nginx が落ちない構成）
    resolver 127.0.0.11 valid=30s;

    location = /health {
        add_header Content-Type application/json always;
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        return 200 '{"status":"ok"}';
    }

    # 同一オリジン経由で FastAPI バックエンドへ転送（過剰な CORS 設定を回避）
    location /api/ {
        set $api_upstream http://python-api:8000;
        rewrite ^/api/(.*)$ /$1 break;
        proxy_pass $api_upstream;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # SPA ルーティング
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

> **Note:** Phase 3 の発展演習として、インラインスタイル（`style={{ ... }}`）を外部 CSS ファイルへ移し、`style-src 'self'` から `'unsafe-inline'` を完全に削除すると、さらに強固な CSP を体感できます。

### `apps/ts-web/Dockerfile`（ハードニング済・Hadolint 準拠）

```dockerfile
# Stage 1: Build（Vite + TypeScript）
FROM node:22-alpine AS builder
WORKDIR /build
COPY package.json package-lock.json tsconfig.json vite.config.ts index.html ./
RUN npm ci
COPY src ./src
RUN npm run build

# Stage 2: Runtime（非root Nginx で静的配信のみ）
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder --chown=101:101 /build/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
```

---

## 6. カスタムセキュリティルール & Pre-commit 設定

### `security/semgrep-rules.yml`（設計規約の自動ガード）

```yaml
rules:
  - id: lab-python-no-shell-true
    languages: [python]
    severity: ERROR
    message: "OSコマンドインジェクション防止のため subprocess で shell=True を使用しないでください。"
    pattern: subprocess.$FUNC(..., shell=True, ...)

  - id: lab-python-no-unsafe-yaml
    languages: [python]
    severity: ERROR
    message: "任意コード実行防止のため yaml.safe_load() を使用してください。"
    pattern: yaml.load($X)

  - id: lab-react-no-dangerously-set-inner-html
    languages: [typescript, javascript]
    severity: ERROR
    message: "DOM XSS 防止のため React の dangerouslySetInnerHTML は使用しないでください。"
    pattern: dangerouslySetInnerHTML={...}

  - id: lab-ts-no-unsafe-object-assign-json
    languages: [typescript, javascript]
    severity: ERROR
    message: "Mass Assignment / Prototype Pollution 防止のため、未検証の JSON.parse 結果を直接 Object.assign しないでください。Zod スキーマで検証してください。"
    pattern: Object.assign($TARGET, JSON.parse(...))

  - id: lab-ts-no-eval
    languages: [typescript, javascript]
    severity: ERROR
    message: "コードインジェクション防止のため eval() の使用を禁止します。"
    pattern: eval(...)
```

### `security/.gitleaks.toml`

```toml
title = "DevSecOps Lab Gitleaks Config"

[extend]
useDefault = true

[[rules]]
id = "lab-custom-api-token"
description = "演習用カスタムトークン形式の漏洩検知"
regex = '''LAB_SECRET_[A-Z0-9]{16,}'''
tags = ["key", "lab"]

[allowlist]
description = "レポート出力ディレクトリを除外"
paths = [
  '''reports/'''
]
```

### `.pre-commit-config.yaml`（Shift-Left：Gitleaks / Ruff / Biome）

```yaml
repos:
  - repo: https://github.com/gitleaks/gitleaks
    rev: v8.22.1
    hooks:
      - id: gitleaks
        args: ["--config=security/.gitleaks.toml"]

  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.8.4
    hooks:
      - id: ruff
        args: ["--config=apps/python-api/pyproject.toml", "--select=S"]
        files: ^apps/python-api/

  - repo: local
    hooks:
      - id: biome-check
        name: Biome Security & Lint Check (React/TS)
        entry: bash -c 'cd apps/ts-web && npx biome check src tests'
        language: system
        pass_filenames: false
        files: ^apps/ts-web/(src|tests)/.*\.(ts|tsx)$
```

---

## 7. GitHub Actions DevSecOps パイプライン

`.github/workflows/devsecops.yml` として配置します。**Secret → SAST → Security TDD & SCA → Container（Hadolint + Trivy）& SBOM → DAST（ZAP）** の5層すべてを自動化します。

```yaml
# .github/workflows/devsecops.yml
name: DevSecOps Pipeline

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:
    inputs:
      scan_juiceshop:
        description: "Juice Shop に対する ZAP 発火検証ジョブを実行する"
        required: false
        default: false
        type: boolean

permissions:
  contents: read
  security-events: write

jobs:
  # ==========================================
  # Stage 1: Secret Scan (Gitleaks)
  # ==========================================
  secret-scan:
    name: 1. Secret Scan (Gitleaks)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Run Gitleaks via Docker
        run: |
          docker run --rm \
            -v "${{ github.workspace }}:/repo:ro" \
            zricethezav/gitleaks:latest \
            detect --source=/repo --config=/repo/security/.gitleaks.toml --verbose

  # ==========================================
  # Stage 2: SAST (Semgrep + Custom Rules)
  # ==========================================
  sast:
    name: 2. SAST (Semgrep)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Semgrep Scan
        run: |
          mkdir -p reports
          docker run --rm \
            -v "${{ github.workspace }}:/src" \
            semgrep/semgrep:latest \
            semgrep scan \
              --config p/python \
              --config p/typescript \
              --config p/react \
              --config p/owasp-top-ten \
              --config /src/security/semgrep-rules.yml \
              --sarif --output /src/reports/semgrep.sarif \
              --error \
              /src/apps

      - name: Upload Semgrep SARIF
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: reports/semgrep.sarif

  # ==========================================
  # Stage 3: Security TDD, Lint & SCA (Python / React)
  # ==========================================
  security-tdd-and-sca:
    name: 3. Security TDD & SCA
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-python@v5
        with:
          python-version: "3.13"

      - name: Python Lint (Ruff Security), Test & pip-audit
        working-directory: apps/python-api
        run: |
          pip install -r requirements-dev.txt
          ruff check --select S .
          pytest -v
          pip-audit -r requirements.txt

      - uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: React + Zod Lint (Biome), Build, Test & npm audit
        working-directory: apps/ts-web
        run: |
          npm ci
          npm run lint
          npm run build
          npm test
          npm audit --omit=dev --audit-level=high

  # ==========================================
  # Stage 4: Container Security (Hadolint + Trivy) & SBOM
  # ==========================================
  container-security:
    name: 4. Container Scan & SBOM (Hadolint / Trivy)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Lint Dockerfiles with Hadolint
        run: |
          docker run --rm -i hadolint/hadolint:latest-alpine < apps/python-api/Dockerfile
          docker run --rm -i hadolint/hadolint:latest-alpine < apps/ts-web/Dockerfile

      - name: Build Docker Images
        run: |
          docker build -t lab-python-api:ci ./apps/python-api
          docker build -t lab-ts-web:ci ./apps/ts-web

      - name: Trivy IaC / Dockerfile Misconfiguration Scan
        uses: aquasecurity/trivy-action@0.29.0
        with:
          scan-type: "config"
          scan-ref: "."
          severity: "HIGH,CRITICAL"
          exit-code: "1"

      - name: Trivy Image Scan (Python API)
        uses: aquasecurity/trivy-action@0.29.0
        with:
          image-ref: "lab-python-api:ci"
          format: "sarif"
          output: "trivy-python.sarif"
          severity: "HIGH,CRITICAL"
          exit-code: "1"

      - name: Trivy Image Scan (React SPA / Nginx)
        uses: aquasecurity/trivy-action@0.29.0
        with:
          image-ref: "lab-ts-web:ci"
          format: "sarif"
          output: "trivy-ts-web.sarif"
          severity: "HIGH,CRITICAL"
          exit-code: "1"

      - name: Generate CycloneDX SBOM (OWASP A03 Supply Chain)
        run: |
          mkdir -p reports
          docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
            -v "${{ github.workspace }}/reports:/reports" \
            aquasec/trivy:latest image --format cyclonedx \
            --output /reports/sbom-python.cdx.json lab-python-api:ci
          docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
            -v "${{ github.workspace }}/reports:/reports" \
            aquasec/trivy:latest image --format cyclonedx \
            --output /reports/sbom-ts-web.cdx.json lab-ts-web:ci

      - name: Upload Trivy SARIF & SBOM Artifacts
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: sbom-and-trivy-reports
          path: |
            reports/sbom-*.cdx.json
            trivy-*.sarif

  # ==========================================
  # Stage 5: DAST (OWASP ZAP)
  # ==========================================
  dast:
    name: 5. DAST (OWASP ZAP)
    needs: [sast, security-tdd-and-sca, container-security]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Prepare Reports Directory
        run: |
          mkdir -p reports
          chmod 777 reports

      - name: Start Target Services
        run: docker compose up -d --build python-api ts-web

      - name: Run ZAP API Scan (Python FastAPI)
        run: docker compose --profile scan run --rm zap-python

      - name: Run ZAP Baseline Scan (React SPA)
        run: docker compose --profile scan run --rm zap-web

      - name: Run ZAP Scan against Juice Shop (Optional Verification)
        if: ${{ github.event.inputs.scan_juiceshop == 'true' }}
        run: |
          docker compose up -d juice-shop
          docker compose --profile scan run --rm zap-juiceshop

      - name: Upload ZAP Reports
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: zap-dast-reports
          path: reports/zap-*.html

      - name: Teardown Lab
        if: always()
        run: docker compose down -v
```

---

## 8. ローカル操作用 `Makefile` と学習ワークフロー

### `Makefile`

```makefile
.PHONY: init bootstrap up down probe scan-secrets scan-sast scan-hadolint scan-trivy scan-zap-py scan-zap-web scan-zap-juice scan-all

init:
	mkdir -p reports
	chmod 777 reports

# 初回のみ実行: apps/ts-web/package-lock.json を生成（npm ci / Trivy SCA 用）
bootstrap:
	cd apps/ts-web && npm install --package-lock-only

up: init
	docker compose up -d --build

down:
	docker compose down -v

probe:
	python3 scripts/attack_probe.py

scan-secrets:
	docker compose --profile scan run --rm gitleaks

scan-sast: init
	docker compose --profile scan run --rm semgrep

scan-hadolint:
	docker compose --profile scan run --rm hadolint

scan-trivy: init
	docker compose --profile scan run --rm trivy-fs

scan-zap-py: init
	docker compose --profile scan run --rm zap-python

scan-zap-web: init
	docker compose --profile scan run --rm zap-web

scan-zap-juice: init
	docker compose --profile scan run --rm zap-juiceshop

scan-all: scan-secrets scan-sast scan-hadolint scan-trivy scan-zap-py scan-zap-web
```

### おすすめの4ステップ演習ループ

1. **初回セットアップ＆ベースライン確認（正常系）**:
   * `make bootstrap` で `apps/ts-web/package-lock.json` を生成後、`make up` で 3 つのサービス（React SPA: `http://127.0.0.1:3000` / Python API: `:8000` / Juice Shop: `:3001`）を起動します。
   * `make probe`（必要に応じて `BURP_PROXY=http://127.0.0.1:8080 make probe`）で SPA の CSP ヘッダや `/api/` 経由の BOLA 挙動を観察し、`make scan-all` がクリーンに通ることを確認します。
2. **Juice Shop で検知能力を体感**:
   * `make scan-zap-juice` を実行して `reports/zap-juiceshop.html` を開き、自作の React SPA（`reports/zap-ts-web.html`）とアラート内容を比較します。
3. **意図的な脆弱性注入（Red）**:
   * **DOM XSS / SAST / Biome 検証**: `apps/ts-web/src/App.tsx` に `dangerouslySetInnerHTML={{ __html: profile.bio }}` を書いて、Biome・Semgrep カスタムルール・Vitest の XSS テストがすべて検知することを確認。
   * **URL スキーム検証**: `apps/ts-web/src/security/schemas.ts` の `isSafeHttpUrl` チェックを外して、Vitest の `javascript:alert(1)` テストが赤くなることを確認。
   * **Secret 検証**: ソース内に `LAB_SECRET_1234567890ABCDEF` を書いて `make scan-secrets` が止まるか確認。
   * **BOLA 検証**: `apps/python-api/app/main.py` の所有者チェック（`if row["owner"] != current_user:`）をコメントアウトし、`pytest` が赤くなることを確認。
4. **修正とパイプライン通過（Green）**:
   * 修正後にテストと全スキャンをパスさせ、GitHub にプッシュして Actions の5ステージがオールグリーンになること、さらに Artifacts に **SBOM（CycloneDX）** と **ZAP HTMLレポート** が生成されることを確認します。