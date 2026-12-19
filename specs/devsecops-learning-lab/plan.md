# devsecops-learning-lab — Technical Plan

Translates approved requirements in `specs/devsecops-learning-lab/spec.md` (WHAT) into component architecture, boundaries, contracts, and file ownership (HOW). Decisions are backed by `specs/devsecops-learning-lab/research.md`.

## Summary

This technical plan designs a self-contained, loopback-isolated DevSecOps learning repository covering all four curriculum phases from `specs/devsecops.md`. It pairs a hardened Python 3.15 (fallback 3.14) FastAPI backend (`apps/python-api`) and a Node 26 Active LTS (fallback 24) React + TypeScript + Zod SPA served via `nginx/nginx-unprivileged` with strict no-`'unsafe-inline'` CSP (`apps/ts-web`) alongside OWASP Juice Shop on an isolated Docker bridge network (`lab-net`). Local pre-commit hooks, containerized security scanners (`--profile scan`), a unified `Makefile`, and a 5-stage GitHub Actions workflow enforce zero `HIGH`/`CRITICAL` findings across Secrets, SAST, Security TDD/SCA, Container/SBOM, and DAST using 100% open-source tooling.

## Architecture Overview

```mermaid
flowchart LR
  Learner["Browser / Burp Suite / attack_probe.py"]
  subgraph Host["Host Loopback (127.0.0.1 only)"]
    P3000["127.0.0.1:3000"]
    P8000["127.0.0.1:8000"]
    P3001["127.0.0.1:3001"]
  end
  subgraph LabNet["Docker Network: lab-net"]
    Web["ts-web (nginx/nginx-unprivileged + React SPA)"]
    API["python-api (FastAPI + Uvicorn)"]
    DB[("SQLite :memory:")]
    Juice["juice-shop (OWASP Juice Shop)"]
    ZAP["OWASP ZAP Scanners (profile: scan)"]
  end
  subgraph StaticScanners["Repo & Image Scanners (profile: scan / CI)"]
    Gitleaks["Gitleaks"]
    Semgrep["Semgrep + Custom Rules"]
    Hadolint["Hadolint"]
    Trivy["Trivy (fs / config / image / SBOM)"]
  end

  Learner --> P3000 --> Web
  Learner -. "Direct API / OpenAPI" .-> P8000 --> API
  Learner -. "Vulnerable Target" .-> P3001 --> Juice
  Web -- "Reverse Proxy /api/* -> /*" --> API
  API -- "Parameterized SQL" --> DB
  ZAP -- "API Scan / Baseline Scan" --> API
  ZAP --> Web
  ZAP -. "Optional" .-> Juice
```

### Runtime & Automation Topology

1. **Same-Origin Application Plane (`lab-net`)**: `ts-web` serves the compiled React SPA (including an external hashed stylesheet so `style-src 'self'` operates without `'unsafe-inline'`) and reverse-proxies `/api/*` requests to `python-api:8000/*`. This eliminates cross-origin API exposure while letting learners inspect raw HTTP traffic via `127.0.0.1:3000` or direct API calls via `127.0.0.1:8000`.
2. **Vulnerable Comparison Plane (`lab-net`)**: OWASP Juice Shop runs on `127.0.0.1:3001` as a known-vulnerable baseline so learners can contrast ZAP DAST alerts (`reports/zap-juiceshop.html`) against the hardened SPA (`reports/zap-ts-web.html`).
3. **Shift-Left & 5-Stage Security Plane**: Pre-commit hooks (Gitleaks, Ruff `S`, Biome), on-demand Docker Compose scanner services (`profiles: ["scan"]`), and `.github/workflows/devsecops.yml` share identical security rule configurations (`security/.gitleaks.toml`, `security/semgrep-rules.yml`, `pyproject.toml`, `biome.json`) and write artifacts under `reports/` (excluded from Git).

## Components

### LabRuntimeOrchestrator

- **Responsibility**: Orchestrates the loopback-isolated target services (`python-api`, `ts-web`, `juice-shop`) and on-demand containerized security scanners (`--profile scan`) on `lab-net`.
- **Public interface**:
  - Default Docker Compose services: `python-api` (`127.0.0.1:8000->8000`), `ts-web` (`127.0.0.1:3000->8080`), `juice-shop` (`127.0.0.1:3001->3000`)
  - Profile `scan` services: `gitleaks`, `semgrep`, `hadolint`, `trivy-fs`, `zap-python`, `zap-web`, `zap-juiceshop`
- **Owns**: Container network topology (`lab-net`), loopback host port mappings, runtime hardening directives (`read_only`, `tmpfs`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`), healthcheck/startup dependencies, and scanner container volume/command wiring in `docker-compose.yml`.
- **Does NOT own**: Application source code, Dockerfile build recipes, scanner rule definitions (`security/*`), or host CLI orchestration (`Makefile`).
- **Requirements**: 1.1, 1.2, 1.3, 1.4, 1.6, 6.3, 6.4, 6.5, 6.6, 6.7

### LearningArtifactsAndProbe

- **Responsibility**: Provides Phase 1–2 Japanese learning documentation, threat model, Git ignore protections for scan outputs, and a stdlib-only HTTP probe script compatible with Burp Suite.
- **Public interface**:
  - CLI entrypoint: `python3 scripts/attack_probe.py` reading optional `LAB_BASE_URL` (default `http://127.0.0.1:3000`) and `BURP_PROXY`
  - Documentation artifacts: `README.md`, `docs/threat-model.md`
  - Git ignore rules in `.gitignore`
- **Owns**: Japanese learner quickstart and 4-step loop documentation, Mermaid DFD/STRIDE/authorization matrix, stdlib HTTP probe helpers (`build_opener`, `probe`), and `reports/` + Python cache exclusions in `.gitignore`.
- **Does NOT own**: Application runtime logic, container definitions, or CI/scanner execution workflows.
- **Requirements**: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7

### PythonApiService

- **Responsibility**: Implements the hardened FastAPI backend with mock `X-User` authentication, BOLA enforcement, Pydantic response filtering, parameterized in-memory SQLite search, security headers, Security TDD suite, and multi-stage non-root container image.
- **Public interface**:
  - `GET /health` -> `200 {"status": "ok"}`
  - `GET /openapi.json` -> OpenAPI 3 specification JSON
  - `GET /notes/{note_id}` (Header `X-User`) -> `200 NoteResponse` | `401` | `403` | `404`
  - `POST /notes/search` (Header `X-User`, JSON `NoteSearchQuery`) -> `200 list[NoteResponse]` | `401` | `422`
  - Quality/test commands: `ruff check .`, `pytest -v`, `pip-audit -r requirements.txt`
- **Owns**: FastAPI application (`apps/python-api/app/main.py`), in-memory SQLite schema/seed records guarded by a module-level `threading.Lock` for safe concurrent reads under OWASP ZAP DAST, Pydantic models (`NoteResponse`, `NoteSearchQuery`), security header middleware, Python Security TDD suite (`tests/test_security.py`), Ruff/pytest config (`pyproject.toml`), separated dependency manifests (`requirements.txt`, `requirements-dev.txt`), and hardened multi-stage `apps/python-api/Dockerfile`.
- **Does NOT own**: Reverse-proxy routing (`/api/` prefix stripping), frontend UI, or Docker Compose network orchestration.
- **Requirements**: 1.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 5.1, 5.2, 5.6

### TsWebSpa

- **Responsibility**: Implements the React + TypeScript (`strict: true`) + Zod frontend SPA with XSS/Tabnabbing/Mass Assignment/Prototype Pollution defenses, external CSS for strict CSP, API response schema verification, Biome security linting, and Vitest Security TDD suite.
- **Public interface**:
  - Validation module (`src/security/schemas.ts`): `isSafeHttpUrl(rawUrl: string): boolean`, `SafeHttpUrlSchema`, `ProfileUpdateSchema`, `NoteResponseSchema`, `UserProfile`, `applyProfileUpdate(current: UserProfile, rawInput: unknown): { ok: true; profile: UserProfile } | { ok: false; error: string }`
  - Root component (`src/App.tsx`): Profile view, profile edit form, and `/api/notes/1` loader UI styled via external `src/App.css`
  - NPM scripts: `dev`, `build` (`tsc --noEmit && vite build`), `lint` (`biome check src tests`), `test` (`vitest run`)
- **Owns**: Frontend TypeScript/React source (`src/*`), external stylesheet (`src/App.css`), HTML entry (`index.html`), Vitest/Testing Library suite (`tests/*`), Vite/Vitest/TS/Biome configs (`vite.config.ts`, `tsconfig.json`, `biome.json`), and npm manifests (`package.json`, `package-lock.json`).
- **Does NOT own**: Nginx HTTP headers/reverse proxy configuration, Docker runtime image config, or backend authorization rules.
- **Requirements**: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 5.3, 5.4, 5.6

### TsWebReverseProxyAndContainer

- **Responsibility**: Serves compiled `ts-web` static assets from an unprivileged Nginx container with strict no-`'unsafe-inline'` CSP headers, `/health` endpoint, SPA fallback routing, and same-origin `/api/*` reverse proxying to `python-api`.
- **Public interface**:
  - HTTP listener `:8080` (mapped to `127.0.0.1:3000` by `LabRuntimeOrchestrator`)
  - `GET /health` -> `200 {"status":"ok"}`
  - `ANY /api/<path>` -> proxied to `http://python-api:8000/<path>`
  - `GET /<spa-route>` -> static file or `/index.html` with strict security headers
- **Owns**: `apps/ts-web/nginx.conf` and multi-stage `apps/ts-web/Dockerfile` (`node:26-alpine` builder -> `nginx/nginx-unprivileged:1.30-alpine` runtime as UID `101`).
- **Does NOT own**: React/Zod client validation logic, Python API endpoints, or Docker Compose host bindings.
- **Requirements**: 1.5, 4.1, 4.10, 4.11, 4.12, 4.13

### SecurityRulesAndShiftLeft

- **Responsibility**: Codifies custom secret detection rules, custom Japanese-messaged Semgrep SAST rules, and local pre-commit Shift-Left hooks shared across developer workflows and CI.
- **Public interface**:
  - Gitleaks config: `security/.gitleaks.toml` (extends default rules, adds `lab-custom-api-token`, allowlists `reports/` and `specs/devsecops\.md`)
  - Semgrep ruleset: `security/semgrep-rules.yml` (5 `ERROR`-severity rules)
  - Pre-commit hooks: `.pre-commit-config.yaml` (`gitleaks`, `ruff --select=S`, `biome-check`)
- **Owns**: Rule patterns, Japanese Semgrep messages, Gitleaks allowlist paths, and pre-commit hook wiring.
- **Does NOT own**: Container execution profiles (`docker-compose.yml`), `Makefile` targets, or CI job orchestration.
- **Requirements**: 5.5, 6.1, 6.2

### LocalAutomationCli

- **Responsibility**: Exposes single-command local targets for initialization, npm lockfile bootstrap, container lifecycle, HTTP probing, and individual or aggregated security scans.
- **Public interface**:
  - `Makefile` targets: `init`, `bootstrap`, `up`, `down`, `probe`, `scan-secrets`, `scan-sast`, `scan-hadolint`, `scan-trivy`, `scan-zap-py`, `scan-zap-web`, `scan-zap-juice`, `scan-all`
- **Owns**: `Makefile` target definitions, report directory preparation (`mkdir -p reports && chmod 777 reports`), and target dependency chaining (`scan-all`).
- **Does NOT own**: Scanner container definitions (`docker-compose.yml`) or CI workflow definitions.
- **Requirements**: 6.8, 6.9

### DevSecOpsCiPipeline

- **Responsibility**: Automates the 5-stage open-source DevSecOps pipeline in GitHub Actions with least-privilege permissions, SARIF uploads, CycloneDX SBOM generation, and optional Juice Shop DAST verification.
- **Public interface**:
  - Triggers: `push` (`main`), `pull_request` (`main`), `workflow_dispatch` (`inputs.scan_juiceshop: boolean`, default `false`)
  - Jobs: `secret-scan` (Stage 1), `sast` (Stage 2), `security-tdd-and-sca` (Stage 3), `container-security` (Stage 4), `dast` (Stage 5, `needs: [sast, security-tdd-and-sca, container-security]`)
  - Uploaded Artifacts: `semgrep.sarif`, `sbom-and-trivy-reports` (`reports/sbom-*.cdx.json`, `trivy-*.sarif`), `zap-dast-reports` (`reports/zap-*.html`)
- **Owns**: `.github/workflows/devsecops.yml` job graph, permissions, runner versions, artifact uploads, and teardown steps.
- **Does NOT own**: Local Docker Compose definitions, application tests, or custom rule file contents (consumes them directly).
- **Requirements**: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8

## Data Model

```mermaid
erDiagram
  USER_PRINCIPAL ||--o{ NOTE : owns
  USER_PRINCIPAL ||--|| USER_PROFILE : represents

  USER_PRINCIPAL {
    string username PK "alice | bob (X-User demo header)"
  }
  NOTE {
    int id PK "1, 2 (SQLite :memory:)"
    string owner FK "Not null; checked against X-User"
    string title "Not null; exposed in NoteResponse"
    string secret_flag "Internal only; never exposed in API"
  }
  USER_PROFILE {
    string id PK "Client state identifier (u1)"
    string displayName "1-40 chars, ^[a-zA-Z0-9 _-]+$"
    string bio "0-200 chars, escaped text"
    string websiteUrl "Empty or http/https URL <= 2048 chars"
    string role "user | admin (immutable via update form)"
  }
```

| Entity | Field | Type | Notes |
|--------|-------|------|-------|
| `notes` (SQLite `:memory:`) | `id` | `INTEGER PRIMARY KEY` | Seeded with `1` (alice) and `2` (bob). |
| `notes` (SQLite `:memory:`) | `owner` | `TEXT NOT NULL` | Enforced against `current_user` for BOLA defense. |
| `notes` (SQLite `:memory:`) | `title` | `TEXT NOT NULL` | Exposed publicly via `NoteResponse`. |
| `notes` (SQLite `:memory:`) | `secret_flag` | `TEXT` | Internal-only (`INTERNAL_ONLY_A`, `INTERNAL_ONLY_B`); stripped by `NoteResponse`. |
| `UserProfile` (SPA client state) | `id` | `string` | Immutable identifier (`"u1"`). |
| `UserProfile` (SPA client state) | `displayName` | `string` | Validated by `ProfileUpdateSchema` (`1..40`, linear-time regex). |
| `UserProfile` (SPA client state) | `bio` | `string` | Validated up to 200 chars; rendered as plain text. |
| `UserProfile` (SPA client state) | `websiteUrl` | `string` | Validated as `""` or `http:`/`https:` URL (`<= 2048` chars). |
| `UserProfile` (SPA client state) | `role` | `"user" \| "admin"` | Never accepted from `ProfileUpdateInput`; preserved across updates. |

## Interfaces / Contracts

### Python API HTTP Contract (`apps/python-api`)

| Method & Path | Auth (`X-User`) | Request Body | Success Response | Error Responses |
|---------------|-----------------|--------------|------------------|-----------------|
| `GET /health` | None | — | `200 {"status": "ok"}` | — |
| `GET /openapi.json` | None | — | `200` OpenAPI 3 JSON | — |
| `GET /notes/{note_id}` | Required (`alice` \| `bob`) | — | `200 {"id": int, "owner": str, "title": str}` | `401` unauthenticated, `403` non-owner (BOLA), `404` missing note |
| `POST /notes/search` | Required (`alice` \| `bob`) | `{"keyword": str (1..50)}` | `200 [{"id": int, "owner": str, "title": str}, ...]` | `401` unauthenticated, `422` validation failure |

- **Mandatory API Response Headers (all responses)**:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`
  - `Cache-Control: no-store`

### Nginx Reverse Proxy & SPA HTTP Contract (`apps/ts-web`)

| Route | Behavior | Mandatory Headers |
|-------|----------|-------------------|
| `GET /health` | Returns `200 {"status":"ok"}` (`application/json`) | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` |
| `ANY /api/<path>` | Proxies to `http://python-api:8000/<path>` via Docker DNS `127.0.0.11` with `Host`, `X-Real-IP`, `X-Forwarded-For` | Preserves upstream API headers |
| `GET /` & SPA routes | Serves static assets or `/index.html`; `server_tokens off` | `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: geolocation=(), microphone=(), camera=()` |

### TypeScript Security Module Contract (`apps/ts-web/src/security/schemas.ts`)

- `isSafeHttpUrl(rawUrl: string): boolean` — Parses URL via standard `URL` constructor; returns `true` iff `protocol` is `"https:"` or `"http:"`.
- `ProfileUpdateSchema` — Strict Zod object (`z.strictObject`) validating `displayName`, `bio`, `websiteUrl` with Japanese validation messages; rejects extra keys (Mass Assignment).
- `NoteResponseSchema` — Zod object validating `{ id: positive int, owner: non-empty string, title: non-empty string }`.
- `applyProfileUpdate(current: UserProfile, rawInput: unknown)` — Checks own keys against `["__proto__", "constructor", "prototype"]` before `ProfileUpdateSchema.safeParse(rawInput)`, returning a discriminated union `{ ok: true; profile: UserProfile } | { ok: false; error: string }`. Never uses `Object.assign` or `any`.

### Custom Scanner & CLI Contracts

- **Gitleaks (`security/.gitleaks.toml`)**: Extends default ruleset; adds rule `lab-custom-api-token` (`LAB_SECRET_[A-Z0-9]{16,}`); allowlists `reports/` and `specs/devsecops\.md`.
- **Semgrep (`security/semgrep-rules.yml`)**: Five `ERROR` rules with Japanese messages: `lab-python-no-shell-true`, `lab-python-no-unsafe-yaml`, `lab-react-no-dangerously-set-inner-html` (JSX element `pattern-either` for self-closing and children forms), `lab-ts-no-unsafe-object-assign-json`, `lab-ts-no-eval`.
- **Attack Probe (`scripts/attack_probe.py`)**: Stdlib-only (`from __future__ import annotations`, `urllib.request`, `urllib.error`, `json`, `os`); env vars `LAB_BASE_URL` (default `http://127.0.0.1:3000`) and optional `BURP_PROXY`; executes three probes (`GET /`, `GET /api/notes/2` as `alice`, `POST /api/notes/search` with SQLi payload as `alice`) with Japanese console headings.
- **Makefile Targets**: `init`, `bootstrap`, `up`, `down`, `probe`, `scan-secrets`, `scan-sast`, `scan-hadolint`, `scan-trivy`, `scan-zap-py`, `scan-zap-web`, `scan-zap-juice`, `scan-all`.

## File Structure Plan

| File | Create/Modify | Responsibility |
|------|---------------|----------------|
| `.gitignore` | Modify | Exclude `reports/` and Python local caches/virtualenvs from Git tracking. |
| `README.md` | Create | Provide the Japanese quickstart covering prerequisites, setup, service URLs, Makefile targets, and the 4-step learning loop. |
| `docs/threat-model.md` | Create | Document the Japanese Phase 2 threat model with Mermaid DFD, STRIDE analysis table, and authorization matrix. |
| `scripts/attack_probe.py` | Create | Execute stdlib-only HTTP probes (with optional `BURP_PROXY`) checking SPA headers, BOLA denial, and SQLi defense with Japanese output. |
| `docker-compose.yml` | Create | Orchestrate loopback-only `python-api`, `ts-web`, and `juice-shop` on `lab-net` plus `--profile scan` security scanner services. |
| `Makefile` | Create | Expose single-command targets for initialization, lockfile bootstrap, container lifecycle, probing, and security scans. |
| `.pre-commit-config.yaml` | Create | Configure local Shift-Left pre-commit hooks for Gitleaks, Ruff security rules, and Biome checks. |
| `security/.gitleaks.toml` | Create | Configure Gitleaks default extension, custom `LAB_SECRET_` rule, and `reports/` + `specs/devsecops\.md` allowlist paths. |
| `security/semgrep-rules.yml` | Create | Define five `ERROR`-severity custom Semgrep rules with Japanese messages guarding Python and React/TS security invariants. |
| `.github/workflows/devsecops.yml` | Create | Automate the 5-stage open-source GitHub Actions DevSecOps pipeline with SARIF uploads, CycloneDX SBOMs, and optional Juice Shop DAST. |
| `apps/python-api/.dockerignore` | Create | Exclude local virtualenvs, caches, and test files from the Python Docker build context. |
| `apps/python-api/requirements.txt` | Create | Pin minimal production Python dependencies (`fastapi`, `uvicorn`, `pydantic`) for runtime images and SBOMs. |
| `apps/python-api/requirements-dev.txt` | Create | Pin Python testing, linting, and SCA dependencies (`pytest`, `httpx`, `ruff`, `pip-audit`) separate from production. |
| `apps/python-api/pyproject.toml` | Create | Configure Ruff (`E`, `F`, `S`, `B`, `tests/*` `S101` ignore) and pytest `pythonpath`. |
| `apps/python-api/app/__init__.py` | Create | Mark `apps/python-api/app` as an explicit Python package. |
| `apps/python-api/app/main.py` | Create | Implement the FastAPI app with seeded in-memory SQLite, `X-User` auth, BOLA defense, response filtering, parameterized search, and security headers. |
| `apps/python-api/tests/test_security.py` | Create | Verify BOLA blocking, `secret_flag` omission, SQLi isolation, auth rejection, and API security headers via pytest. |
| `apps/python-api/Dockerfile` | Create | Build a Hadolint-clean multi-stage non-root Python runtime image containing only production wheels and app source. |
| `apps/ts-web/.dockerignore` | Create | Exclude local `node_modules`, build artifacts, and tests from the frontend Docker build context. |
| `apps/ts-web/package.json` | Create | Declare React, Zod, Vite, Vitest, Testing Library, TypeScript, and Biome dependencies and lifecycle scripts. |
| `apps/ts-web/package-lock.json` | Create | Pin exact npm dependency trees for `npm ci`, `npm audit`, and Trivy filesystem SCA scanning. |
| `apps/ts-web/tsconfig.json` | Create | Configure TypeScript strict mode (`strict: true`, `noEmit: true`, `react-jsx`) with `"types": ["vite/client", "vitest/globals", "@testing-library/jest-dom"]` for external CSS imports and test globals. |
| `apps/ts-web/vite.config.ts` | Create | Configure Vite React bundling, local `/api` dev proxy, and Vitest `jsdom` test runner settings. |
| `apps/ts-web/biome.json` | Create | Enforce Biome `recommended` rules and `error`-level security rules (`noDangerouslySetInnerHtml`, `noDangerouslySetInnerHtmlWithChildren`, `noBlankTarget`). |
| `apps/ts-web/index.html` | Create | Provide the Japanese HTML5 shell mounting `#root` with no inline scripts or inline styles. |
| `apps/ts-web/src/main.tsx` | Create | Mount the `App` component under React `StrictMode`. |
| `apps/ts-web/src/App.css` | Create | Provide external layout styling so strict CSP `style-src 'self'` operates with zero `'unsafe-inline'`. |
| `apps/ts-web/src/security/schemas.ts` | Create | Define Zod runtime boundary schemas (`SafeHttpUrlSchema`, `ProfileUpdateSchema`, `NoteResponseSchema`), `isSafeHttpUrl`, and `applyProfileUpdate`. |
| `apps/ts-web/src/App.tsx` | Create | Render the React profile display, validated edit form, safe external link, and `/api/notes/1` loader with Japanese labels and alerts. |
| `apps/ts-web/tests/setup.ts` | Create | Register `@testing-library/jest-dom/vitest` DOM assertion matchers. |
| `apps/ts-web/tests/security.test.tsx` | Create | Verify `javascript:` URL blocking, XSS auto-escaping, `noopener noreferrer`, Mass Assignment denial, and Prototype Pollution safety via Vitest. |
| `apps/ts-web/nginx.conf` | Create | Serve SPA assets with strict no-`'unsafe-inline'` CSP and security headers, `/health`, SPA fallback, and lazy-DNS `/api/` reverse proxy. |
| `apps/ts-web/Dockerfile` | Create | Build a Hadolint-clean multi-stage image compiling Vite assets on Node Alpine and serving via `nginx/nginx-unprivileged` as UID `101`. |

## Error Handling & Edge Cases

- Missing or unknown `X-User` header on protected Python API routes → return HTTP `401 Unauthorized` with all security headers intact (maps to 3.4, 3.10).
- Authenticated user requests another user's `note_id` → return HTTP `403 Forbidden` without leaking title or `secret_flag` (maps to 3.5, 3.6).
- Authenticated user requests non-existent `note_id` → return HTTP `404 Not Found` (maps to 3.7).
- Empty, missing, or >50-char `keyword` on `POST /notes/search` → return HTTP `422 Unprocessable Entity` via Pydantic validation (maps to 3.9).
- SQLi payload (`' OR '1'='1`) in `POST /notes/search` → safely bound as SQLite parameter scoped to `owner = current_user`, returning `200 []` (maps to 3.8, 5.1).
- Non-HTTP(S) URL scheme (`javascript:`, `data:`), unrecognized field (`role`, `isAdmin`), or prototype-polluting key (`__proto__`, `constructor`, `prototype`) in SPA profile update → reject update, preserve current `UserProfile` and `Object.prototype`, render Japanese message in `role="alert"` (maps to 4.5, 4.6, 5.3).
- `/api/notes/1` returns non-2xx HTTP status, malformed JSON/schema, or network error in SPA → keep UI stable and display Japanese error message in `role="alert"` (maps to 4.8).
- `python-api` DNS not yet resolved when Nginx starts → lazy resolution (`resolver 127.0.0.11` + `set $api_upstream`) plus Compose `depends_on: condition: service_healthy` prevents crash loops (maps to 1.3, 4.11).
- Non-2xx HTTP response (such as `403`) during `scripts/attack_probe.py` execution → catch `urllib.error.HTTPError`, log status/reason/200-char body snippet, and continue remaining probes (maps to 2.6).
- Read-only container root filesystem (`read_only: true`) → SQLite runs in `:memory:` with a module-level `threading.Lock` serializing shared-connection reads under concurrent ZAP DAST requests, Nginx writes cache/PIDs to `tmpfs` mounts (`/tmp`, `/var/cache/nginx`, `/var/run`), and Python uses `/tmp` `tmpfs` (maps to 1.4, 3.1, 6.7).
- Reference specification file containing example secret string (`specs/devsecops.md`) → excluded by narrow path in `security/.gitleaks.toml` (`specs/devsecops\.md`, `reports/`) while `apps/`, `scripts/`, `README.md`, and all other `specs/` files remain scanned (maps to 6.1, 6.3).
- OWASP ZAP container writing HTML reports to host bind mount `./reports` → `Makefile` `init` and CI Stage 5 create `reports/` with `chmod 777` so the unprivileged ZAP user writes reports without permission errors (maps to 6.7, 7.6).
- CI Stage 5 failure or cancellation → teardown step runs with `if: always()` (`docker compose down -v`) and uploads any generated ZAP HTML reports before exit (maps to 7.6).

## Constitution Compliance

No project constitution file (`.sdd/memory/constitution.md`) is present in this greenfield repository. The design is verified against the core SDD plan principles and user-approved scope constraints:

| Principle | Status | Notes |
|-----------|--------|-------|
| Strict Type Safety (Python hints, TS `strict: true`, zero `any`) | ✅ | Enforced in `PythonApiService` (Pydantic + annotated FastAPI deps) and `TsWebSpa` (`tsconfig.json` `strict: true`, `unknown` + Zod schemas). |
| Component Boundary Isolation | ✅ | Every component declares explicit `Owns` / `Does NOT own` contracts aligned 1:1 with the File Structure Plan. |
| Security-First Defaults (Loopback-only, Strict CSP, Zero `HIGH`/`CRITICAL`) | ✅ | `127.0.0.1` port binds, `style-src 'self'` with external `App.css`, unprivileged maintained `nginx/nginx-unprivileged`, and local/CI `--error`/`--exit-code 1` gates. |
| 100% Open-Source Tooling | ✅ | Zero paid SaaS dependencies or secret tokens across local scanners and `.github/workflows/devsecops.yml`. |
| Language Policy (Japanese learner text, English code/specs) | ✅ | Enforced across `README.md`, `docs/threat-model.md`, UI labels/alerts, `attack_probe.py` stdout, and `security/semgrep-rules.yml`. |

## Requirements Traceability

| Requirement ID | Component(s) |
|----------------|--------------|
| 1.1 | `LabRuntimeOrchestrator` |
| 1.2 | `LabRuntimeOrchestrator` |
| 1.3 | `LabRuntimeOrchestrator` |
| 1.4 | `LabRuntimeOrchestrator`, `PythonApiService`, `TsWebReverseProxyAndContainer` |
| 1.5 | `PythonApiService`, `TsWebReverseProxyAndContainer` |
| 1.6 | `LabRuntimeOrchestrator` |
| 2.1 | `LearningArtifactsAndProbe` |
| 2.2 | `LearningArtifactsAndProbe` |
| 2.3 | `LearningArtifactsAndProbe` |
| 2.4 | `LearningArtifactsAndProbe` |
| 2.5 | `LearningArtifactsAndProbe` |
| 2.6 | `LearningArtifactsAndProbe` |
| 2.7 | `LearningArtifactsAndProbe` |
| 3.1 | `PythonApiService` |
| 3.2 | `PythonApiService` |
| 3.3 | `PythonApiService` |
| 3.4 | `PythonApiService` |
| 3.5 | `PythonApiService` |
| 3.6 | `PythonApiService` |
| 3.7 | `PythonApiService` |
| 3.8 | `PythonApiService` |
| 3.9 | `PythonApiService` |
| 3.10 | `PythonApiService` |
| 4.1 | `TsWebSpa`, `TsWebReverseProxyAndContainer` |
| 4.2 | `TsWebSpa` |
| 4.3 | `TsWebSpa` |
| 4.4 | `TsWebSpa` |
| 4.5 | `TsWebSpa` |
| 4.6 | `TsWebSpa` |
| 4.7 | `TsWebSpa` |
| 4.8 | `TsWebSpa` |
| 4.9 | `TsWebSpa` |
| 4.10 | `TsWebReverseProxyAndContainer` |
| 4.11 | `TsWebReverseProxyAndContainer` |
| 4.12 | `TsWebReverseProxyAndContainer` |
| 4.13 | `TsWebReverseProxyAndContainer` |
| 5.1 | `PythonApiService` |
| 5.2 | `PythonApiService` |
| 5.3 | `TsWebSpa` |
| 5.4 | `TsWebSpa` |
| 5.5 | `SecurityRulesAndShiftLeft` |
| 5.6 | `PythonApiService`, `TsWebSpa` |
| 6.1 | `SecurityRulesAndShiftLeft` |
| 6.2 | `SecurityRulesAndShiftLeft` |
| 6.3 | `LabRuntimeOrchestrator`, `SecurityRulesAndShiftLeft` |
| 6.4 | `LabRuntimeOrchestrator`, `SecurityRulesAndShiftLeft` |
| 6.5 | `LabRuntimeOrchestrator`, `PythonApiService`, `TsWebReverseProxyAndContainer` |
| 6.6 | `LabRuntimeOrchestrator` |
| 6.7 | `LabRuntimeOrchestrator` |
| 6.8 | `LocalAutomationCli` |
| 6.9 | `LocalAutomationCli`, `LabRuntimeOrchestrator` |
| 7.1 | `DevSecOpsCiPipeline` |
| 7.2 | `DevSecOpsCiPipeline`, `SecurityRulesAndShiftLeft` |
| 7.3 | `DevSecOpsCiPipeline`, `SecurityRulesAndShiftLeft` |
| 7.4 | `DevSecOpsCiPipeline`, `PythonApiService`, `TsWebSpa` |
| 7.5 | `DevSecOpsCiPipeline`, `PythonApiService`, `TsWebReverseProxyAndContainer` |
| 7.6 | `DevSecOpsCiPipeline`, `LabRuntimeOrchestrator` |
| 7.7 | `DevSecOpsCiPipeline`, `LabRuntimeOrchestrator` |
| 7.8 | `DevSecOpsCiPipeline` |
