# devsecops-learning-lab — Requirements

## Overview

Build a local, self-contained DevSecOps learning repository ("DevSecOps入門") based on `specs/devsecops.md` for learners practicing web application security end-to-end. The repository delivers a hardened Python (FastAPI) backend API, a TypeScript (React + Zod + Nginx) frontend SPA with a strict Content Security Policy, OWASP Juice Shop as a deliberately vulnerable comparison target, Phase 1–2 learning artifacts (an HTTP probe script and threat model), Phase 3 Security TDD suites, and a 5-stage open-source DevSecOps automation pipeline spanning local pre-commit/Docker scanners and GitHub Actions CI.

Reference guide: `specs/devsecops.md`

## Clarifications

### Session 2026-12-19

- Q: Should this specification deliver all four learning phases from `specs/devsecops.md` in one milestone (apps, learning artifacts, local Docker scanners, and GitHub Actions CI), or limit the first milestone to a subset of phases? → A: Full 4-phase lab + root `README.md` (Option A — deliver all components in `specs/devsecops.md` across Phases 1–4 plus a concise root `README.md` quickstart).
- Q: Because the pipeline blocks on `HIGH` and `CRITICAL` vulnerabilities in `pip-audit`, `npm audit`, and Trivy, should dependency and container base-image versions be updated as needed to pass scans cleanly, or kept pinned verbatim to the versions listed in `specs/devsecops.md`? → A: Allow security-driven version updates (Option A), using Python 3.14 or 3.15 and Node 24 or 26 (preferring the latest supported LTS/stable release compatible with all dependencies and security scanners).
- Q: What language should be used for learner-facing content inside the repository—specifically the UI validation errors, `docs/threat-model.md`, `README.md`, `scripts/attack_probe.py` output, and custom Semgrep rule messages? → A: Japanese learner-facing content + English code/comments (Option A — Japanese for `README.md`, `docs/threat-model.md`, UI labels/validation errors, `attack_probe.py` console output, and Semgrep messages; English for code identifiers, code comments, and SDD spec artifacts).
- Q: Should `apps/ts-web` enforce a fully strict Content Security Policy (`style-src 'self'` with external CSS and no `'unsafe-inline'`) from the start, or keep the inline style and `'unsafe-inline'` from `specs/devsecops.md` as a stretch exercise for learners? → A: Fully strict CSP from the start (Option A — move inline layout styling to an external CSS file and remove `'unsafe-inline'` from `style-src` in `nginx.conf`).
- Q: What level of local verification should be required before marking the implementation done, and should OWASP ZAP DAST scans ignore non-failing warnings (`-I`, as in `specs/devsecops.md`) or fail the pipeline on any warning? → A: Full local end-to-end verification + ZAP `-I` (Option A — require local pass on `pytest`, `ruff`, `vitest`, `biome`, `tsc`/`vite build`, `docker compose up` + `make probe`, and `make scan-all` with ZAP `-I`, plus valid GitHub Actions workflow).

## Scope

- **In scope**:
  - Phase 1–2 learning artifacts (`docs/threat-model.md`, `scripts/attack_probe.py`) and local `docker-compose.yml` running `python-api`, `ts-web`, and OWASP Juice Shop bound strictly to `127.0.0.1`.
  - Phase 3 applications with Security TDD: `apps/python-api` (Python 3.14 or 3.15, FastAPI + Pydantic + in-memory SQLite + pytest + Ruff + hardened Dockerfile) and `apps/ts-web` (Node 24 or 26, React + TypeScript + Zod + Vitest + Biome + Nginx reverse proxy + external CSS with strict CSP `style-src 'self'` and no `'unsafe-inline'` + hardened Dockerfile).
  - Dependency and container base-image versions may be updated beyond `specs/devsecops.md` as needed so `pip-audit`, `npm audit`, and Trivy pass with zero `HIGH`/`CRITICAL` findings on the initial baseline.
  - Phase 4 DevSecOps automation: `.pre-commit-config.yaml`, `security/semgrep-rules.yml`, `security/.gitleaks.toml`, local Docker scanner profiles (`gitleaks`, `semgrep`, `hadolint`, `trivy-fs`, `zap-python`, `zap-web`, `zap-juiceshop`), `Makefile`, and `.github/workflows/devsecops.yml` (5-stage pipeline with CycloneDX SBOM).
  - Root `README.md` quickstart covering setup, commands, and the 4-step learning loop.
  - Language policy: Japanese for learner-facing materials (`README.md`, `docs/threat-model.md`, UI labels/validation errors, `attack_probe.py` output, Semgrep messages); English for code comments and SDD specification files.
  - Verification baseline: Full local end-to-end verification (`pytest`, `ruff`, `vitest`, `biome`, `tsc`/`vite build`, `docker compose up`, `make probe`, and `make scan-all` with OWASP ZAP `-I` enabled) plus validated GitHub Actions workflow.
- **Out of scope**:
  - Production authentication/database infrastructure (real JWT/OAuth2 IdP, external RDBMS, TLS termination, cloud deployment).
  - SaaS-only security scanners requiring paid tokens or external accounts.

## Glossary

| Term | Definition |
|------|------------|
| **BOLA** | Broken Object Level Authorization — accessing or modifying another user's resource by substituting an object identifier (e.g. `note_id`). |
| **CSP** | Content Security Policy — HTTP response header restricting allowed sources of scripts, styles, connections, frames, and other assets. |
| **CycloneDX SBOM** | Software Bill of Materials in CycloneDX JSON format enumerating container OS packages and application dependencies for supply-chain auditing (OWASP A03). |
| **DAST** | Dynamic Application Security Testing — black-box/runtime scanning of live HTTP services (OWASP ZAP API Scan and Baseline Scan). |
| **DFD** | Data Flow Diagram — architectural diagram mapping trust boundaries, processes, data stores, and data flows for threat modeling. |
| **Mass Assignment** | Vulnerability where unvalidated user input overwrites privileged or unintended fields (such as `role`). |
| **Prototype Pollution** | JavaScript vulnerability where crafted keys (`__proto__`, `constructor`, `prototype`) mutate shared object prototypes. |
| **SAST** | Static Application Security Testing — source-level pattern and taint analysis (Semgrep, Ruff `S`, Biome security rules). |
| **SCA** | Software Composition Analysis — auditing third-party dependencies for known CVEs (`pip-audit`, `npm audit`, Trivy). |
| **Security TDD** | Test-Driven Development workflow using security assertions to verify attacks fail (Green) and intentional regressions are caught (Red). |
| **STRIDE** | Threat modeling mnemonic: Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege. |

## Requirements

### Requirement 1: Local Isolated Lab Environment and Container Runtime

As a learner running vulnerable and hardened services locally, I want an isolated, loopback-only container runtime so that I can safely observe traffic and run attacks without exposing lab services to the local network.

**Acceptance Criteria**

1.1 WHEN a learner starts the lab with the default service profile, THE lab environment SHALL launch `python-api`, `ts-web`, and `juice-shop` attached to a dedicated isolated bridge network (`lab-net`) without launching security scanner containers.
1.2 THE lab environment SHALL bind all published host ports exclusively to the loopback interface `127.0.0.1` (`127.0.0.1:8000` for `python-api`, `127.0.0.1:3000` for `ts-web`, and `127.0.0.1:3001` for `juice-shop`).
1.3 THE lab environment SHALL define health checks for `python-api`, `ts-web`, and `juice-shop`, and SHALL delay starting `ts-web` until `python-api` reports healthy.
1.4 WHILE running `python-api` and `ts-web`, THE lab environment SHALL enforce container runtime hardening consisting of non-root user execution, a read-only root filesystem with minimal writable `tmpfs` mounts (`/tmp` for `python-api`; `/tmp`, `/var/cache/nginx`, and `/var/run` for `ts-web`), all Linux capabilities dropped (`ALL`), and `no-new-privileges` enabled.
1.5 THE custom application container images (`python-api` and `ts-web`) SHALL use multi-stage builds so that runtime images contain only production runtime artifacts and exclude development dependencies, test frameworks, and build toolchains.
1.6 WHERE the `scan` profile is enabled, THE lab environment SHALL make containerized security scanner services (`gitleaks`, `semgrep`, `hadolint`, `trivy-fs`, `zap-python`, `zap-web`, and `zap-juiceshop`) available on demand without altering the default startup set.

### Requirement 2: Phase 1–2 Learning Artifacts and Documentation

As a learner progressing through Phases 1 and 2, I want Japanese learning documentation, a threat model, and a zero-dependency HTTP probe script so that I can inspect raw HTTP behavior, route traffic through Burp Suite, and map threats to concrete controls.

**Acceptance Criteria**

2.1 THE repository SHALL provide a root `README.md` written in Japanese that documents prerequisites, initial setup (`make bootstrap` and `make up`), local service URLs, available `Makefile` commands, and the 4-step learning loop (baseline verification, Juice Shop scanner comparison, intentional vulnerability injection, and remediation).
2.2 THE repository SHALL provide `docs/threat-model.md` written in Japanese containing a Mermaid Data Flow Diagram (DFD) of the browser, SPA/reverse proxy, API, and in-memory database; a STRIDE threat analysis table covering `ts-web`, `python-api`, and supply-chain threats with mitigations and verification methods; and an authorization matrix mapping unauthenticated and authenticated roles (`alice`, `bob`) across `GET /health`, `GET /notes/{id}`, and `POST /notes/search`.
2.3 THE attack probe script (`scripts/attack_probe.py`) SHALL execute using only the Python standard library without requiring third-party packages.
2.4 WHEN `scripts/attack_probe.py` is executed without environment overrides, THE attack probe script SHALL send requests to `http://127.0.0.1:3000` covering (a) `GET /` for SPA security headers and CSP inspection, (b) `GET /api/notes/2` with header `X-User: alice` to verify BOLA denial via the reverse proxy, and (c) `POST /api/notes/search` with header `X-User: alice` and body `{"keyword": "' OR '1'='1"}` to verify SQL injection defense, printing Japanese section headers and status/header/body summaries to stdout.
2.5 WHERE `LAB_BASE_URL` or `BURP_PROXY` environment variables are set, THE attack probe script SHALL target the configured base URL and route HTTP/HTTPS requests through the specified proxy server.
2.6 IF any probed endpoint returns an HTTP error status (such as `403`), THEN THE attack probe script SHALL catch the HTTP error, print the status code, reason phrase, and response body excerpt (up to 200 characters), and continue executing remaining probes without crashing.
2.7 THE repository `.gitignore` SHALL exclude the generated `reports/` directory and Python local cache/environment artifacts from Git version control so scan reports are not accidentally committed.

### Requirement 3: Python Backend API Security and Functionality

As a learner practicing API security controls (OWASP API Security Top 10), I want a hardened Python FastAPI service with object-level authorization, response filtering, parameterized queries, and security headers so that I can verify defenses and practice Security TDD.

**Acceptance Criteria**

3.1 THE Python API (`apps/python-api`) SHALL target Python 3.14 or 3.15, separate production dependencies (`requirements.txt`) from development/testing/audit dependencies (`requirements-dev.txt`), and operate against an in-memory data store seeded with at least two user-owned notes (`id=1` owned by `alice`, `id=2` owned by `bob`, each carrying an internal `secret_flag`) so that it functions under a read-only container filesystem.
3.2 THE Python API SHALL expose an OpenAPI 3 specification document at `GET /openapi.json` describing its endpoints and schemas for automated DAST discovery.
3.3 WHEN a client requests `GET /health`, THE Python API SHALL respond with HTTP `200` and JSON body `{"status": "ok"}` without requiring authentication.
3.4 IF a client requests `GET /notes/{note_id}` or `POST /notes/search` without an `X-User` header or with an `X-User` value outside the permitted demo set (`alice`, `bob`), THEN THE Python API SHALL reject the request with HTTP `401`.
3.5 WHEN an authenticated user requests `GET /notes/{note_id}` for a note they own, THE Python API SHALL respond with HTTP `200` and a JSON object containing only `id`, `owner`, and `title`, omitting the internal `secret_flag` field.
3.6 IF an authenticated user requests `GET /notes/{note_id}` for a note owned by a different user, THEN THE Python API SHALL reject the request with HTTP `403` (BOLA prevention).
3.7 IF an authenticated user requests `GET /notes/{note_id}` for a non-existent note ID, THEN THE Python API SHALL respond with HTTP `404`.
3.8 WHEN an authenticated user submits `POST /notes/search` with a JSON body containing `keyword` of length 1 to 50 characters, THE Python API SHALL execute a parameterized query scoped to the authenticated user's own notes and return HTTP `200` with a JSON array of matching public note records (`id`, `owner`, `title`), ensuring SQL injection payloads such as `' OR '1'='1` never return another user's notes.
3.9 IF a client submits `POST /notes/search` with a missing, empty, or over-50-character `keyword`, THEN THE Python API SHALL reject the request with HTTP `422`.
3.10 THE Python API SHALL attach the following security response headers to every HTTP response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and `Cache-Control: no-store`.

### Requirement 4: TypeScript Frontend SPA Security and Reverse Proxy

As a learner practicing frontend defense-in-depth, I want a React + TypeScript + Zod SPA behind a hardened same-origin Nginx reverse proxy with a strict Content Security Policy so that I can verify XSS, Mass Assignment, Prototype Pollution, Tabnabbing, and CSP protections.

**Acceptance Criteria**

4.1 THE TypeScript SPA (`apps/ts-web`) SHALL target Node 24 or 26 for development, type-checking (`strict: true`), testing, and production asset building, and SHALL serve compiled static assets from an unprivileged Nginx container listening on port `8080` with server version tokens disabled (`server_tokens off`).
4.2 THE TypeScript SPA SHALL render user profile data (`displayName`, `bio`, `role`, and optional `Website` link) using safe text output without raw HTML injection, so that HTML or script payloads entered into profile fields are displayed literally as escaped text and never create injected DOM elements.
4.3 WHEN a profile contains a valid `http://` or `https://` `websiteUrl`, THE TypeScript SPA SHALL render the external link with `target="_blank"` and `rel="noopener noreferrer"` to prevent Reverse Tabnabbing.
4.4 IF a profile's `websiteUrl` is empty or fails safe-URL validation, THEN THE TypeScript SPA SHALL omit the external link element.
4.5 WHEN a user submits a profile update, THE TypeScript SPA SHALL validate input at runtime with strict boundary rules: `displayName` trimmed to 1–40 characters matching the linear-time pattern `^[a-zA-Z0-9 _-]+$` (ReDoS-safe), `bio` up to 200 characters, and `websiteUrl` either empty or an `http:`/`https:` URL up to 2048 characters.
4.6 IF a profile update payload contains a non-HTTP(S) URL scheme (such as `javascript:` or `data:`), unrecognized extra properties (such as `role` or `isAdmin`), or prototype-polluting keys (`__proto__`, `constructor`, `prototype`), THEN THE TypeScript SPA SHALL reject the update without modifying the stored profile or `Object.prototype` and SHALL present a Japanese validation error message in an accessible alert region (`role="alert"`).
4.7 WHEN a user triggers the note-loading action in the UI, THE TypeScript SPA SHALL request `GET /api/notes/1` on the same origin with header `X-User: alice`, validate the JSON response against a strict runtime schema (`id` positive integer, `owner` non-empty string, `title` non-empty string), and display the verified note.
4.8 IF the note-loading request receives a non-2xx HTTP status, fails due to a network error, or fails runtime schema validation, THEN THE TypeScript SPA SHALL display a Japanese error message in an accessible alert region (`role="alert"`).
4.9 THE TypeScript SPA SHALL place all layout styling in an external stylesheet file rather than inline `style` attributes so that the application renders cleanly under a strict Content Security Policy without `'unsafe-inline'`.
4.10 THE reverse proxy (`apps/ts-web/nginx.conf`) SHALL attach the following headers to SPA responses: `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy: geolocation=(), microphone=(), camera=()`.
4.11 WHEN a client requests `/api/<path>` on the reverse proxy, THE reverse proxy SHALL forward the request to `http://python-api:8000/<path>` using lazy Docker DNS resolution while preserving client forwarding headers, eliminating the need for permissive cross-origin (CORS) headers on the API.
4.12 WHEN a client requests `GET /health` on the reverse proxy, THE reverse proxy SHALL respond with HTTP `200`, `Content-Type: application/json`, body `{"status":"ok"}`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`.
4.13 WHEN a client requests any unmatched non-API route on the reverse proxy, THE reverse proxy SHALL fall back to `/index.html` for SPA client routing.

### Requirement 5: Security TDD, Static Analysis, and Shift-Left Quality Gates

As a learner practicing Shift-Left Security TDD, I want automated security test suites, security-focused linters, and pre-commit hooks for both Python and TypeScript so that regressions in authorization, input validation, XSS, and unsafe coding patterns fail immediately during development.

**Acceptance Criteria**

5.1 THE Python security test suite (`apps/python-api/tests/test_security.py`) SHALL verify via `pytest` that (a) BOLA access by `alice` to `bob`'s note (`id=2`) returns HTTP `403`, (b) `secret_flag` is absent from `GET /notes/1` responses, (c) a SQL injection payload (`' OR '1'='1`) in `POST /notes/search` returns an empty result set rather than leaking other users' notes, and (d) baseline security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`) are present.
5.2 THE Python linting configuration (`apps/python-api/pyproject.toml`) SHALL enable Ruff rule sets `E`, `F`, `S` (security), and `B`, exempting `S101` (`assert`) only within `tests/*`, and `ruff check` SHALL pass with zero violations on the baseline codebase.
5.3 THE TypeScript security test suite (`apps/ts-web/tests/security.test.tsx`) SHALL verify via `vitest` that (a) submitting `javascript:alert(1)` as `Website URL` displays a Japanese validation alert and leaves the existing safe link intact, (b) submitting `<img src="x" onerror="alert(1)" />` in `Bio` renders literal text with zero `<img>` elements in the DOM, (c) rendered external links carry `rel="noopener noreferrer"`, (d) Mass Assignment attempting to set `role: "admin"` is rejected, and (e) Prototype Pollution JSON containing `"__proto__"` is rejected without mutating `Object.prototype`.
5.4 THE TypeScript linting and build configuration (`apps/ts-web/biome.json`, `apps/ts-web/package.json`) SHALL enforce Biome security rules `noDangerouslySetInnerHtml`, `noDangerouslySetInnerHtmlWithChildren`, and `noBlankTarget` at `error` severity, and `npm run lint`, `npm run build` (`tsc --noEmit && vite build`), and `npm test` SHALL all exit `0` on the baseline codebase.
5.5 THE repository SHALL provide `.pre-commit-config.yaml` configuring local Shift-Left hooks for Gitleaks (using `security/.gitleaks.toml`), Ruff security checks (`--select=S`) scoped to `apps/python-api/`, and Biome checks scoped to `apps/ts-web/` TypeScript/TSX source and test files.
5.6 THE Python and TypeScript dependency manifests and lockfiles SHALL pass `pip-audit -r requirements.txt` and `npm audit --omit=dev --audit-level=high` with zero `HIGH` or `CRITICAL` vulnerabilities on the initial baseline.

### Requirement 6: Local Security Scanners, Custom Rules, and Command Interface

As a learner practicing local DevSecOps feedback loops, I want custom secret/SAST rules, containerized scanners, and single-command Makefile targets so that I can verify zero-finding baselines and immediately detect intentionally injected vulnerabilities without paid SaaS tools.

**Acceptance Criteria**

6.1 THE Gitleaks configuration (`security/.gitleaks.toml`) SHALL extend the default Gitleaks ruleset, define a custom rule (`lab-custom-api-token`) matching `LAB_SECRET_[A-Z0-9]{16,}`, and allowlist `reports/` and the reference guide `specs/devsecops.md` (which contains a literal example token) while scanning all application, script, documentation, and remaining specification files.
6.2 THE custom Semgrep ruleset (`security/semgrep-rules.yml`) SHALL define five `ERROR`-severity rules with Japanese messages blocking: (a) Python `subprocess` calls with `shell=True`, (b) Python unsafe `yaml.load()`, (c) React `dangerouslySetInnerHTML`, (d) unsafe `Object.assign(..., JSON.parse(...))`, and (e) JavaScript/TypeScript `eval()`.
6.3 WHEN `make scan-secrets` is executed, THE local scanner suite SHALL run Gitleaks in a container against the repository mounted read-only using `security/.gitleaks.toml` and exit non-zero if any secret matches.
6.4 WHEN `make scan-sast` is executed, THE local scanner suite SHALL run Semgrep in a container against `apps/` using community packs (`p/python`, `p/typescript`, `p/react`, `p/owasp-top-ten`) plus `security/semgrep-rules.yml` and write a SARIF report to `reports/semgrep.sarif`.
6.5 WHEN `make scan-hadolint` is executed, THE local scanner suite SHALL lint both `apps/python-api/Dockerfile` and `apps/ts-web/Dockerfile` with Hadolint and exit `0` on the baseline Dockerfiles.
6.6 WHEN `make scan-trivy` is executed, THE local scanner suite SHALL scan the repository filesystem with Trivy for `vuln`, `misconfig`, and `secret` findings at `HIGH` and `CRITICAL` severities and report zero `HIGH`/`CRITICAL` findings on the baseline repository.
6.7 WHEN `make scan-zap-py`, `make scan-zap-web`, or `make scan-zap-juice` is executed while the target services are healthy, THE local scanner suite SHALL run OWASP ZAP in a container on `lab-net` with warning-ignore flag `-I` enabled — API Scan against `http://python-api:8000/openapi.json` producing `reports/zap-python-api.html`, Baseline Scan against `http://ts-web:8080` producing `reports/zap-ts-web.html`, and Baseline Scan against `http://juice-shop:3000` producing `reports/zap-juiceshop.html`.
6.8 THE repository `Makefile` SHALL expose single-command targets `init`, `bootstrap`, `up`, `down`, `probe`, `scan-secrets`, `scan-sast`, `scan-hadolint`, `scan-trivy`, `scan-zap-py`, `scan-zap-web`, `scan-zap-juice`, and `scan-all` (running `scan-secrets`, `scan-sast`, `scan-hadolint`, `scan-trivy`, `scan-zap-py`, and `scan-zap-web`).
6.9 WHEN `make scan-all` is executed against the clean baseline environment, THE local scanner suite SHALL complete all six baseline scans and exit `0`.

### Requirement 7: 5-Stage DevSecOps CI Pipeline and Supply Chain Artifacts

As a learner integrating security controls into continuous integration, I want a 5-stage open-source GitHub Actions workflow covering secrets, SAST, Security TDD/SCA, container security/SBOM, and DAST so that every push and pull request is gated consistently with local checks.

**Acceptance Criteria**

7.1 THE CI pipeline (`.github/workflows/devsecops.yml`) SHALL trigger on pushes to `main`, pull requests targeting `main`, and manual `workflow_dispatch` with an optional boolean input `scan_juiceshop` defaulting to `false`, and SHALL declare minimal top-level permissions (`contents: read` and `security-events: write`).
7.2 WHEN the CI pipeline runs Stage 1 (`secret-scan`), THE CI pipeline SHALL check out full Git history (`fetch-depth: 0`) and run Gitleaks with `security/.gitleaks.toml`, failing the job on any detected secret.
7.3 WHEN the CI pipeline runs Stage 2 (`sast`), THE CI pipeline SHALL execute Semgrep against `apps/` with `p/python`, `p/typescript`, `p/react`, `p/owasp-top-ten`, and `security/semgrep-rules.yml` using `--error`, write `reports/semgrep.sarif`, and upload the SARIF file even if the scan step fails.
7.4 WHEN the CI pipeline runs Stage 3 (`security-tdd-and-sca`), THE CI pipeline SHALL run Python `ruff check --select S .`, `pytest -v`, and `pip-audit -r requirements.txt` under the repository's selected Python 3.14 or 3.15 version, and SHALL run `npm ci`, `npm run lint`, `npm run build`, `npm test`, and `npm audit --omit=dev --audit-level=high` under the repository's selected Node 24 or 26 version.
7.5 WHEN the CI pipeline runs Stage 4 (`container-security`), THE CI pipeline SHALL lint both Dockerfiles with Hadolint, build both application container images, fail on any `HIGH` or `CRITICAL` finding from Trivy IaC/config scan and Trivy image scans of both images, generate CycloneDX SBOM files (`reports/sbom-python.cdx.json` and `reports/sbom-ts-web.cdx.json`), and upload Trivy SARIF and SBOM files as workflow artifacts.
7.6 WHEN Stages 2, 3, and 4 all succeed, THE CI pipeline SHALL run Stage 5 (`dast`) by starting `python-api` and `ts-web` via Docker Compose, executing `zap-python` and `zap-web` scans, uploading `reports/zap-*.html` as workflow artifacts, and always tearing down the Docker Compose stack (`docker compose down -v`) regardless of scan outcome.
7.7 WHERE the workflow is triggered via `workflow_dispatch` with `scan_juiceshop` set to `true`, THE CI pipeline Stage 5 SHALL also start `juice-shop` and execute `zap-juiceshop` so learners can observe DAST alert detection on a known-vulnerable target.
7.8 THE CI pipeline SHALL execute exclusively with open-source tooling and require zero paid SaaS credentials or third-party scanner API tokens.

## Non-Functional Requirements

- **Security & Baseline Cleanliness**: The initial baseline repository and built container images SHALL pass `pip-audit`, `npm audit --omit=dev --audit-level=high`, Trivy filesystem/IaC/image scans, Hadolint, Gitleaks, and Semgrep with `0` `HIGH` or `CRITICAL` vulnerabilities and `0` blocking rule errors.
- **Network Isolation**: `100%` of host-published container ports SHALL bind strictly to `127.0.0.1` so deliberately vulnerable targets (including OWASP Juice Shop) are unreachable from external LAN hosts.
- **Runtime & Dependency Compatibility**: Python components SHALL use a single consistent Python 3.14 or 3.15 version, and TypeScript/React components SHALL use a single consistent Node 24 or 26 version across Dockerfiles, local tooling configs, and GitHub Actions, selecting the latest supported release compatible with all dependencies and security scanners.
- **Language Policy**: `100%` of learner-facing text (`README.md`, `docs/threat-model.md`, SPA UI labels/validation errors/API errors, `scripts/attack_probe.py` console output, and `security/semgrep-rules.yml` rule messages) SHALL be written in Japanese; `100%` of code identifiers, code comments, and SDD specification artifacts SHALL be written in English.
- **Accessibility & Validation Safety**: Profile and API validation errors in `apps/ts-web` SHALL render inside semantic `role="alert"` regions, and input regex validation SHALL use linear-time patterns free of nested quantifiers (ReDoS-safe) with response latency under 50 ms for maximum-length inputs.
- **Zero-Cost Reproducibility**: `100%` of local and CI security scans SHALL run using open-source tools and container images without requiring paid SaaS licenses or secret API tokens.
- **End-to-End Verification Gate**: Before implementation is marked complete, the full local verification suite (`pytest`, `ruff`, `vitest`, `biome`, `tsc --noEmit && vite build`, `docker compose up -d --build`, `make probe`, and `make scan-all` with ZAP `-I`) SHALL execute cleanly with exit code `0`, and `.github/workflows/devsecops.yml` SHALL be syntactically valid YAML aligned with local checks.

## Out of Scope / Future Work

- Production identity providers (OAuth2/OIDC, signed JWT verification, password hashing, session management) — replaced by the `X-User` demo header for learning clarity.
- Persistent external databases (PostgreSQL/MySQL) and database migration frameworks — replaced by read-only-compatible in-memory SQLite.
- Production TLS termination, custom domain hosting, and cloud deployment manifests.
- Paid or token-gated SaaS security scanners (e.g., Snyk Cloud, SonarCloud, Veracode).
- Removing the `-I` flag from OWASP ZAP to fail CI on non-error warnings (documented as an optional learner hardening exercise).

---

_Initialized: 2026-12-19T11:26:13+09:00_
