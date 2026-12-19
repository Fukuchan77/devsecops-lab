# PDCA — Check Phase (`devsecops-learning-lab`)

## 1. Execution Summary

- **Feature**: `devsecops-learning-lab`
- **Branch**: `feat/devsecops-learning-lab`
- **Phase**: `implemented` (all 6 top-level sections and leaf tasks marked complete in `tasks.md`)
- **Language**: `en` (per `spec.json`; learner-facing repo artifacts in Japanese per project policy)
- **Selected Runtimes**: Python `3.14` (`3.14.11` host / `python:3.14-slim`), Node `26` (`v26.15.1` host / `node:26-alpine`)
- **Execution Mode**: Sequential fallback (host `mise`/Rancher Desktop binaries required sandbox bypass, so work proceeded sequentially in disjoint file boundaries)

## 2. Plan vs. Actual Comparison

| Area | Planned (`plan.md` / `spec.md`) | Actual Result | Status |
|------|----------------------------------|---------------|--------|
| **Phase 1–2 Learning Artifacts** | `.gitignore`, Japanese `README.md`, `docs/threat-model.md`, stdlib-only `scripts/attack_probe.py` | All delivered; `reports/` ignored by `.gitignore:160`; `attack_probe.py` validated as stdlib-only with `http://`/`https://` scheme guard (Ruff `S310`) | PASS |
| **Python Backend API (`apps/python-api`)** | FastAPI + in-memory SQLite + `X-User` auth + BOLA `403` + `secret_flag` stripping + parameterized search + security headers + `pytest` + Ruff `E,F,S,B` + `pip-audit` + multi-stage non-root Dockerfile | `pytest -v` (10 passed), `ruff check .` (0 errors), `pip-audit -r requirements.txt` (0 known vulnerabilities), non-root UID `10001:10001`, no `pytest` in runtime image | PASS |
| **TypeScript SPA & Reverse Proxy (`apps/ts-web`)** | React + TS `strict: true` + Zod + external `App.css` (no `'unsafe-inline'`) + `vitest` + Biome security rules + `npm audit` + `nginx/nginx-unprivileged` | `vitest run` (8 passed), `biome check src tests` (0 errors), `tsc --noEmit && vite build` passed, `npm audit --omit=dev --audit-level=high` (0 vulnerabilities), non-root UID `101`, no `node` in runtime image | PASS |
| **Shift-Left Rules & Hooks** | `security/.gitleaks.toml`, `security/semgrep-rules.yml` (5 `ERROR` rules in Japanese), `.pre-commit-config.yaml` | TOML/YAML validated; narrow Gitleaks allowlist (`^reports/`, `^specs/devsecops\.md$`); hooks aligned with local tooling | PASS |
| **Docker Compose & Makefile** | Loopback-only `127.0.0.1` ports, `lab-net`, hardened runtime (`read_only`, `tmpfs`, `cap_drop: [ALL]`, `no-new-privileges`), `--profile scan`, 13 Makefile targets | `make up` reached healthy for all 3 services; `make probe` verified strict CSP, BOLA `403`, SQLi `200 []`, `/health` `200 {"status":"ok"}`, SPA fallback; `make down` tore down cleanly | PASS |
| **Local Security Scanners (`make scan-all`)** | Gitleaks, Semgrep, Hadolint, Trivy `fs`, OWASP ZAP (`python-api`, `ts-web`) with exit `0` | All 6 passed: Gitleaks (0 leaks across 9 commits), Semgrep (253 rules, 0 findings), Hadolint (0 findings), Trivy `fs` (0 `HIGH`/`CRITICAL`), ZAP `python-api` (`FAIL-NEW: 0, PASS: 119`), ZAP `ts-web` (`FAIL-NEW: 0, PASS: 65`) | PASS |
| **Container Image Trivy Scans** | Zero `HIGH`/`CRITICAL` findings on `lab-python-api:local` and `lab-ts-web:local` (CI Stage 4 gate `--exit-code 1`) | Upstream base-image CVEs remain unpatched in pulled tags: `setuptools 70.3.0` (`CVE-2025-47273`) in `python:3.14-slim` and `busybox`/`busybox-binsh`/`ssl_client` `1.37.0-r32` (`CVE-2026-124747`, `CVE-2026-38754`) in Alpine `3.24.4` (`nginx/nginx-unprivileged:1.30-alpine`) | PARTIAL / GAP |
| **GitHub Actions Pipeline** | 5-stage open-source `.github/workflows/devsecops.yml` with CycloneDX SBOMs, SARIF upload, optional `scan_juiceshop` | Authored and committed; not yet executed on GitHub Actions remote (expected for local-first milestone) | PASS (static) |

## 3. Verification Highlights

- **Runtime Hardening Confirmed**:
  - `Readonly=true`, `CapDrop=[ALL]`, `SecOpt=[no-new-privileges:true]`
  - Non-root UIDs: `10001:10001` (`lab-python-api`), `101` (`lab-ts-web`)
  - Dev tool exclusion confirmed: no `pytest` in `lab-python-api`, no `node` in `lab-ts-web`
- **Generated Artifacts Confirmed Ignored by Git**:
  - `reports/semgrep.sarif`
  - `reports/zap-python-api.html`
  - `reports/zap-ts-web.html`
  - `reports/zap.yaml`
- **In-Flight Deviations & Fixes During Implementation**:
  1. `scripts/attack_probe.py`: Added explicit `http://`/`https://` scheme validation before `urllib.request.Request` to satisfy Ruff `S310`.
  2. `apps/ts-web/package.json`: Upgraded `vitest` to 5.x (with matching `vite` and `@vitejs/plugin-react`) to clear transitive `tinypool` critical and `@vitest/mocker` moderate advisories.
  3. `apps/ts-web/biome.json`: Moved `noBlankTarget` under `security` to match Biome `2.6.11` schema.
  4. `apps/ts-web/nginx.conf`: Changed `proxy_set_header Host` to `python-api` to resolve a Semgrep finding.
  5. `apps/python-api/Dockerfile`: Changed `USER appuser` to numeric `USER 10001:10001` to satisfy Hadolint `DL3066`.
  6. Both Dockerfiles: Added `apt-get upgrade` / `apk upgrade --no-cache` (and `pip install --upgrade "setuptools>=78.1.1"`) in response to Trivy image findings.

## 4. Open Gaps & Risks

1. **Upstream Base-Image CVEs Blocking Strict Trivy Image Gate (`HIGH`/`CRITICAL`)**:
   - `python:3.14-slim` still triggers `setuptools 70.3.0` (`CVE-2025-47273`) even after `pip install --upgrade "setuptools>=78.1.1"` (likely a vendored or bundled `dist-info`/wheel inside the base image or ensurepip cache).
   - `nginx/nginx-unprivileged:1.30-alpine` (Alpine `3.24.4`) still carries `busybox`/`busybox-binsh`/`ssl_client` `1.37.0-r32` (`CVE-2026-124747`, `CVE-2026-38754`) not yet patched in that Alpine package stream.
   - Impact: When `.github/workflows/devsecops.yml` Stage 4 runs `trivy image --exit-code 1` on GitHub Actions, it will fail unless the upstream base images are updated, the stale `setuptools` metadata is removed, or a scoped `.trivyignore` / `--ignore-unfixed` policy is documented and applied.
2. **Incomplete `pdca/do.md` Log**:
   - `specs/devsecops-learning-lab/pdca/do.md` only recorded Wave 1 (`1.1`, `1.2`, `2.1`, `3.1`, `4.1`). Waves 2–5 and Stage 6 were recorded in `tasks.md` Implementation Notes instead.
3. **CI Pipeline Remote Execution Untested**:
   - `.github/workflows/devsecops.yml` has not run on GitHub Actions yet; only local equivalents were executed.
4. **Optional Proof Checks**:
   - All baseline scans passed (`make scan-all` exit `0`), and `pdca/check.md` notes that the negative-mutation checks listed in `tasks.md` for `5.3` / `6` were summarized qualitatively rather than individually logged with raw stderr outputs in `do.md`.

## 5. Overall Assessment

- **Implementation Completeness**: High — all planned application, documentation, container, scanner, Makefile, and CI artifacts are implemented and committed on `feat/devsecops-learning-lab`.
- **Lab Readiness**: Ready for local learner use (`make up`, `make probe`, `make scan-all`, `make down`).
- **CI Gate Readiness**: Blocked on Stage 4 Trivy image scan until the upstream `setuptools` / Alpine `busybox` CVEs are resolved or explicitly handled.
