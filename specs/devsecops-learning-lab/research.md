# devsecops-learning-lab — Discovery & Research Log

Created during `/sdd-plan` on 2026-12-19. Records investigations, verified versions, architecture decisions, and risks informing `plan.md`.

## Discovery type

New feature (full)

## Investigations

### Runtime & Base Image Compatibility (Python 3.14/3.15, Node 24/26, Nginx)

- **Question**: Which Python (3.14 vs 3.15), Node (24 vs 26), and unprivileged Nginx base image tags are actively supported and compatible with FastAPI/Pydantic, Vite/Vitest/React/Biome, Hadolint, and Trivy?
- **Findings**:
  - **Node.js 26 (`node:26-alpine`)** is Active LTS (since Oct 28, 2026; EOL Apr 30, 2029); **Node.js 24 (`node:24-alpine`)** is Maintenance LTS (since Oct 20, 2026; EOL Apr 30, 2028). Both are valid; `node:26-alpine` is the current Active LTS, with `node:24-alpine` as fallback if any frontend dev tool lacks Node 26 binaries.
  - **Python 3.14 (`python:3.14-slim`)** has mature wheel coverage across FastAPI, Pydantic v2, Ruff, and `pip-audit`; **Python 3.15 (`python:3.15-slim`)** is supported by Pydantic v2.14+ (requires verifying prebuilt `pydantic-core` wheels for the chosen target architecture during implementation).
  - **`nginxinc/nginx-unprivileged` is archived**; the official maintained repository moved to **`nginx/nginx-unprivileged`** (e.g., `nginx/nginx-unprivileged:1.30-alpine` or current pinned stable Alpine tag). Using the archived namespace would risk unpatched OS CVEs in Trivy.
- **Evidence**: Node.js release schedule (nodejs.org), Pydantic docs (pydantic.dev), Docker Hub `nginx/nginx-unprivileged` migration notices.

### Python & Frontend Dependency APIs and Versions

- **Question**: What are the latest compatible versions and breaking API changes for FastAPI/Pydantic/Uvicorn/Ruff/pip-audit, Zod, Biome, and GitHub Actions?
- **Findings**:
  - **Python stack**: FastAPI `0.168.x`, Pydantic `2.14.x` (`pydantic-core 2.50.x`), Uvicorn `0.55.x`, Ruff `0.17.x`, `pip-audit 2.10.x`. Both Python 3.14 and 3.15 are supported by Pydantic 2.14+ and Ruff 0.17+.
  - **Zod v4**: Introduces `z.strictObject({...})` (replacing chained `.strict()`, though `.strict()` remains as a deprecated alias) and unified `error` parameter on refinements/validators. Requires TypeScript 5.5+.
  - **Biome v2**: Keeps `lint/security/noDangerouslySetInnerHtml` and `lint/security/noBlankTarget` in the `security` group (enabled by default in `recommended` at `"error"` severity).
  - **GitHub Actions**: Latest major tags include `actions/checkout@v7` (or `@v4+`), `actions/setup-python@v7`, `actions/setup-node@v7`, `github/codeql-action/upload-sarif@v4`, and `aquasecurity/trivy-action@0.36.0` (note: check compatibility with current GitHub-hosted runner versions before finalizing exact CI tags).
- **Evidence**: PyPI package pages, Biome v2 rule docs (biomejs.dev), Zod v4 docs (zod.dev), GitHub Action release pages.

### Semgrep TSX Rule Syntax & Gitleaks Allowlist Pitfalls

- **Question**: Will the reference `security/semgrep-rules.yml` and `security/.gitleaks.toml` from `specs/devsecops.md` work cleanly against this repository?
- **Findings**:
  - **Gitleaks false-positive risk**: `specs/devsecops.md` line 1418 contains a literal example token (`LAB_SECRET_` followed by 16 alphanumeric characters), which matches the custom rule regex `LAB_SECRET_[A-Z0-9]{16,}`. Without allowlisting `specs/devsecops\.md`, `make scan-secrets` and CI Stage 1 would fail immediately on the baseline repo. Narrowing the path allowlist to `reports/` and `specs/devsecops\.md` (while keeping `README.md` and other `specs/` files free of contiguous matching literals) resolves baseline false positives while preserving secret detection across the rest of the repository.
  - **Semgrep TSX pattern**: Raw attribute fragments like `dangerouslySetInnerHTML={...}` can fail to parse in Semgrep's TSX parser; valid JSX element patterns use `pattern-either` covering self-closing `<$EL dangerouslySetInnerHTML={...} />` and element-with-children `<$EL dangerouslySetInnerHTML={...}>...</$EL>`.
  - **Local/CI exit-code parity**: Adding `--error` to local `semgrep` and `--exit-code 1` to local `trivy-fs` in `docker-compose.yml` aligns `make scan-all` with CI blocking gates.
- **Evidence**: `specs/devsecops.md:1417`, Semgrep JSX rule documentation (semgrep.dev).

### Local Environment & Testing Library Peer Dependencies

- **Question**: What local toolchain constraints and frontend test peer dependencies must the plan account for?
- **Findings**:
  - `@testing-library/react` v16 requires `@testing-library/dom` as an explicit peer dependency alongside `jsdom` and `@testing-library/jest-dom`.
  - Biome v2 (`@biomejs/biome` 2.x) retains all three required security rules (`noDangerouslySetInnerHtml`, `noDangerouslySetInnerHtmlWithChildren`, `noBlankTarget`) under `linter.rules.security`.
  - Host macOS default `/usr/bin/python3` is Python 3.9.6 (sufficient for `scripts/attack_probe.py` if stdlib typing uses `from __future__ import annotations`, which avoids `dict[str, str] | None` runtime `TypeError` on Python 3.9!).
- **Evidence**: Local command output (`python3 --version` -> `Python 3.9.6`), npm `@testing-library/react` v16 peer deps, Biome v2 rule docs.

## Existing patterns to reuse

| Pattern | Location | Why reuse |
|---------|----------|-----------|
| Reference learning architecture & 4-phase roadmap | `specs/devsecops.md` | Authoritative curriculum specification for all four phases, endpoints, threat model, and scanner configs. |
| Baseline Node/JS ignore rules | `.gitignore` | Existing repository ignore patterns to extend with `reports/` and Python cache/venv rules. |

## External dependencies

| Dependency | Version | Purpose | Verified |
|------------|---------|---------|----------|
| `python:3.15-slim` (fallback `3.14-slim`) | `3.15` / `3.14` | Python API container base image & CI runtime | Official Docker Hub / python.org (Oct 2026 / Oct 2025) |
| `fastapi` | `>=0.168,<1` (pinned in `requirements.txt`) | Backend REST API & OpenAPI generation | PyPI (`0.168.3` verified) |
| `pydantic` | `>=2.14,<3` (pinned in `requirements.txt`) | Request/response schema validation | PyPI (`2.14.4`, Python 3.15 support) |
| `uvicorn` | `>=0.55,<1` (pinned in `requirements.txt`) | ASGI server for FastAPI | PyPI (`0.55.0` verified) |
| `pytest`, `httpx`, `ruff`, `pip-audit` | Latest clean pinned in `requirements-dev.txt` | Security TDD, SAST (`S` rules), SCA | PyPI (`ruff 0.17.7`, `pip-audit 2.10.1`) |
| `node:26-alpine` (fallback `24-alpine`) | `26` (Active LTS) / `24` (Maint LTS) | SPA build, Vitest, Biome, `npm audit` | nodejs.org (Node 26 Active LTS Oct 2026) |
| `nginx/nginx-unprivileged` | `1.30-alpine` (or current pinned stable Alpine) | Non-root static SPA hosting & `/api/` reverse proxy | Docker Hub (`nginxinc/` archived; migrated to `nginx/`) |
| `react`, `react-dom` | `^19.x` | SPA UI library | npm |
| `zod` | `^4.x` (or `^3.24+`) | Runtime input & API response boundary validation | zod.dev (`z.strictObject()` in v4) |
| `@biomejs/biome` | `^2.x` | Security linting (`noDangerouslySetInnerHtml`, `noBlankTarget`) | biomejs.dev (v2.6.x verified) |
| `vite`, `@vitejs/plugin-react`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `typescript` | Latest clean compatible versions in `package.json` + `package-lock.json` | Build, strict TS check, Security TDD | npm / Snyk version check |
| `zricethezav/gitleaks:latest` & pre-commit `v8.30.1` | `v8.30.1` / `latest` | Secret scanning (local + CI) | GitHub Releases |
| `semgrep/semgrep:latest` | `latest` | Multi-language SAST + custom YAML rules | Docker Hub / Semgrep |
| `hadolint/hadolint:latest-alpine` | `latest-alpine` | Dockerfile best-practice & security linting | Docker Hub |
| `aquasec/trivy:latest` & `aquasecurity/trivy-action` | `v0.36.0` / `latest` | Filesystem, IaC, image CVE scanning & CycloneDX SBOM | GitHub Releases |
| `ghcr.io/zaproxy/zaproxy:stable` | `stable` | DAST API Scan & Baseline Scan | GHCR / OWASP ZAP |
| `bkimminich/juice-shop:latest` | `latest` | Known-vulnerable comparison target | Docker Hub |

## Architecture decisions

### ADR-1: Runtime Versions — Python 3.15 + Node 26 Active LTS (with 3.14 / 24 Fallbacks)

- **Context**: Requirements mandate Python 3.14 or 3.15 and Node 24 or 26, preferring the latest supported LTS/stable release compatible with all dependencies and security scanners, while passing `pip-audit`, `npm audit`, and Trivy with zero `HIGH`/`CRITICAL` findings.
- **Decision**: Target **Python 3.15 (`python:3.15-slim`)** and **Node 26 (`node:26-alpine`, Active LTS)** consistently across Dockerfiles, Ruff `target-version`, and `.github/workflows/devsecops.yml`. If any required wheel or scanner binary lacks Python 3.15 or Node 26 compatibility during local verification, fall back uniformly to Python 3.14 (`python:3.14-slim`) or Node 24 (`node:24-alpine`, Maintenance LTS).
- **Alternatives**: Pinning verbatim to Python 3.13 / Node 22 from `specs/devsecops.md` — rejected because user clarifications explicitly require Python 3.14/3.15 and Node 24/26 and security-driven updates.
- **Consequences**: Maximizes security patch runway and minimizes base-image CVEs; requires confirming wheel availability on the target Docker architecture during build verification.

### ADR-2: Official `nginx/nginx-unprivileged` Image & External CSS for Strict CSP

- **Context**: `nginxinc/nginx-unprivileged` is archived, and Requirement 4.8–4.10 mandates strict CSP (`style-src 'self'` with zero `'unsafe-inline'`).
- **Decision**: Use the official maintained **`nginx/nginx-unprivileged:1.30-alpine`** (pinned stable Alpine tag) as the runtime stage for `apps/ts-web`, and extract all layout styling from inline JSX `style={{ ... }}` into `apps/ts-web/src/App.css` bundled by Vite as a same-origin stylesheet.
- **Alternatives**: Keeping archived `nginxinc/nginx-unprivileged:1.27-alpine` or keeping `'unsafe-inline'` in `style-src` — rejected due to unpatched CVE exposure and explicit strict-CSP requirement.
- **Consequences**: Eliminates archived base-image risk and achieves full CSP compliance without inline styles; Vite automatically emits hashed `/assets/*.css` loaded from `'self'`.

### ADR-3: Zod v4 Strict Object Validation (`z.strictObject`) with Explicit Prototype-Key Guard

- **Context**: `apps/ts-web` must reject unknown keys (Mass Assignment) and prototype-polluting keys (`__proto__`, `constructor`, `prototype`) while remaining compatible with React 19, Vite, Vitest, and TypeScript strict mode.
- **Decision**: Adopt Zod v4 using `z.strictObject({...})` for `ProfileUpdateSchema`, retaining an explicit own-property check for `__proto__`, `constructor`, and `prototype` in `applyProfileUpdate` before schema parsing, and keeping a Zod schema (`NoteResponseSchema`) for `/api/notes/1` response validation.
- **Alternatives**: Staying on Zod v3 `.strict()` — viable fallback if any tooling conflict arises, though Zod v4 offers smaller bundle size and faster parsing with cleaner strict-object semantics.
- **Consequences**: Cleanly enforces runtime boundary security with zero `any` types and direct Vitest compatibility.

### ADR-4: Same-Origin Nginx Reverse Proxy Over CORS

- **Context**: The browser SPA (`:3000`) calls `python-api` (`:8000`). Opening CORS on `python-api` increases attack surface and complexity.
- **Decision**: Route all browser API requests through `ts-web` Nginx `/api/*` -> `http://python-api:8000/*` using Docker's embedded DNS resolver (`resolver 127.0.0.11 valid=30s`) with a variable upstream (`set $api_upstream`), keeping `python-api` free of permissive CORS headers and keeping SPA `connect-src 'self'`.
- **Alternatives**: Direct browser-to-`:8000` calls with `CORSMiddleware` — rejected because it widens `connect-src` and contradicts Phase 2 threat-model design.
- **Consequences**: Enforces strict same-origin isolation; Nginx starts cleanly even if DNS resolution is delayed, while Docker Compose `depends_on: condition: service_healthy` ensures upstream readiness.

### ADR-5: Gitleaks Path Allowlist for Reference Specs & Stdlib-Compatible Probe Script

- **Context**: `specs/devsecops.md` contains a literal example matching `LAB_SECRET_[A-Z0-9]{16,}`, and host macOS default `/usr/bin/python3` is Python 3.9.6.
- **Decision**: Allowlist `reports/` and `specs/devsecops\.md` paths in `security/.gitleaks.toml` (never allowlisting the secret regex globally), avoid embedding a contiguous matching secret literal in `README.md` or other `specs/` files, and add `from __future__ import annotations` in `scripts/attack_probe.py` so `make probe` runs on Python 3.9+ standard library without requiring a newer host Python.
- **Alternatives**: Removing `specs/devsecops.md` or allowlisting the token value globally — rejected because `specs/devsecops.md` is the reference curriculum and a global value allowlist would break the Phase 4 secret-injection exercise.
- **Consequences**: Clean baseline Gitleaks passes both locally and in CI while reliably failing whenever a learner injects `LAB_SECRET_...` into application code, and `make probe` works out-of-the-box with system `python3`.

## Risks & open questions

- ⚠️ **Python 3.15 / Node 26 binary or scanner edge cases** — mitigation: validate `docker build`, `pip-audit`, `npm audit`, and Trivy during implementation; fall back uniformly to `python:3.14-slim` or `node:24-alpine` if a transitive native wheel or scanner breaks.
- ⚠️ **Transient OS package CVEs in slim/alpine base images** — mitigation: pin the latest patched `python:3.15-slim` / `nginx/nginx-unprivileged:1.30-alpine` tags and verify zero `HIGH`/`CRITICAL` findings with Trivy image scan; upgrade OS packages only if an unpatched base-image CVE appears.
- ⚠️ **OWASP ZAP container write permissions on macOS/Linux bind mounts** — mitigation: `Makefile` `init` target and CI Step 5 create `reports/` with `chmod 777 reports` so the non-root `zap` container user can write HTML reports reliably.
- ⚠️ **Semgrep `p/*` registry rules require network access** — mitigation: local `make scan-sast` and CI Stage 2 pull `p/python`, `p/typescript`, `p/react`, `p/owasp-top-ten` from Semgrep Registry; during local verification, ensure Docker has outbound internet access (and remember `reports/` is mounted read-write).
- ❓ **Exact pinned package patch versions (`requirements.txt`, `requirements-dev.txt`, `package-lock.json`)** — to resolve in: `/sdd-impl` when installing dependencies and running `pip-audit`, `npm audit`, and Trivy to verify zero `HIGH`/`CRITICAL` advisories.
