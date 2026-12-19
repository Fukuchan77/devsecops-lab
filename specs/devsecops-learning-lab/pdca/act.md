# PDCA — Act Phase (`devsecops-learning-lab`)

## 1. Check Phase Summary

- **Overall Result**: Successful local implementation (`PASS` across unit tests, security linters, dependency audits, runtime hardening, live HTTP probes, and all 6 baseline `make scan-all` checks).
- **CI / Image Gate Caveat**: Local Trivy container image scans (`--ignore-unfixed --severity HIGH,CRITICAL --exit-code 1`) still report upstream base-image packages not yet remediated in the pulled tags:
  - `python:3.14-slim`: `setuptools 70.3.0` (`CVE-2025-47273`) under `Target: Python` even after running `pip install --upgrade "setuptools>=78.1.1"`.
  - `nginx/nginx-unprivileged:1.30-alpine` (Alpine `3.24.4`): `busybox` / `busybox-binsh` / `ssl_client` `1.37.0-r32` (`CVE-2026-124747`, `CVE-2026-38754`).
- **Artifacts Validated**: `pytest -v` (10 passed), `ruff check .` (0 errors), `vitest run` (8 passed), `biome check src tests` (0 errors), `tsc --noEmit && vite build`, `pip-audit`, `npm audit`, Gitleaks (0 leaks across 9 commits), Semgrep (253 rules, 0 findings), Hadolint (0 findings), Trivy `fs` (0 `HIGH`/`CRITICAL`), OWASP ZAP `python-api` (`FAIL-NEW: 0, PASS: 119`), OWASP ZAP `ts-web` (`FAIL-NEW: 0, PASS: 65`).

## 2. Success Pattern Formalized

- **Pattern Created**: `.sdd/patterns/loopback-devsecops-lab-pipeline.md`
- **Core Idea**: Pair a hardened same-origin reverse-proxy SPA (strict CSP with external CSS, zero `'unsafe-inline'`) and an in-memory API behind loopback-only (`127.0.0.1`) Docker Compose networking with on-demand `--profile scan` containers, shared custom rule configs (`security/`), and a 5-stage open-source CI workflow.
- **Why It Worked**:
  - Keeping all scanner rules in version-controlled files (`security/.gitleaks.toml`, `security/semgrep-rules.yml`, `pyproject.toml`, `biome.json`) guaranteed parity between pre-commit hooks, local Docker scanners, and GitHub Actions.
  - Using same-origin reverse proxying (`/api/*` -> `http://python-api:8000/*`) eliminated CORS complexity and allowed a single `LAB_BASE_URL` probe target.
  - Adopting external CSS and numeric non-root UIDs from the start cleared strict CSP, Hadolint, and ZAP checks with minimal rework.

## 3. Learnings-to-Rules Mapping

| Learning / Friction Observed | Concrete Rule or Practice Going Forward |
|------------------------------|-----------------------------------------|
| `proxy_set_header Host $host;` triggered a Semgrep finding in `nginx.conf` | Set an explicit upstream `Host` header (e.g., `python-api`) when reverse-proxying inside an internal Docker network unless host-header passthrough is strictly required. |
| `USER appuser` triggered Hadolint `DL3066` (or non-numeric UID warnings) in `apps/python-api/Dockerfile` | Prefer explicit numeric `USER <uid>:<gid>` (e.g., `USER 10001:10001`) in runtime Dockerfiles to satisfy container linters and Kubernetes `runAsNonRoot` checks unambiguously. |
| Upgrading `setuptools` via `pip install --upgrade` did not remove Trivy's `setuptools 70.3.0` finding in `python:3.14-slim` | Inspect bundled/vendored `ensurepip` wheels and `dist-info` paths (`find / -name '*setuptools*'`) when Trivy flags Python stdlib/base-image packaging tools; either remove unneeded build tooling in the runtime stage or pin a newer base image digest. |
| `vitest` transitive dependencies introduced `critical`/`moderate` advisories in `npm audit` | Run `npm audit --audit-level=high` (not just `--omit=dev`) early during project scaffolding so dev-toolchain CVEs are resolved by upgrading major versions before feature code accumulates. |
| Biome v2 schema moved `noBlankTarget` under `security` | Verify linter rule categories against the exact installed Biome major version during scaffolding to avoid silent misconfiguration or CLI failures. |
| `urllib.request.Request` triggered Ruff `S310` in stdlib-only scripts | Always validate URL schemes explicitly (`parsed.scheme in {"http", "https"}`) before passing dynamic URLs to `urllib.request.Request`. |
| `pdca/do.md` stopped after Wave 1 while later waves went into `tasks.md` notes | Update `pdca/do.md` at the end of every wave so Check/Act reflection has a single chronological execution record. |

## 4. Process Improvements

1. **Pre-Flight Base Image CVE Check**: Add a quick `trivy image` check on chosen base images (`python:*-slim`, `nginx/nginx-unprivileged:*-alpine`) during planning/scaffolding, before finalizing Dockerfile recipes.
2. **Consistent PDCA Wave Logging**: Keep wave-level verification summaries and failure/fix records inside `pdca/do.md` (with `tasks.md` referencing it) to avoid duplicating or splitting evidence across two files.
3. **Explicit Trivy Remediation Policy for CI**: Define up front whether upstream unpatched base-image CVEs block CI (`--exit-code 1` with no exceptions), require image switching (e.g., Debian-slim / distroless / Chainguard), or use a time-bounded `.trivyignore` with justification comments.

## 5. Next Actions

1. **Resolve Stage 4 Trivy Image Scan Findings** (before expecting green GitHub Actions CI):
   - In `apps/python-api/Dockerfile`: inspect where `setuptools 70.3.0` resides in `python:3.14-slim` (`ensurepip` or leftover wheel metadata) and remove/upgrade it cleanly, or update to a patched base image tag.
   - In `apps/ts-web/Dockerfile`: re-test with a newer `nginx/nginx-unprivileged` tag once Alpine patches `busybox`/`ssl_client` `1.37.0-r32`, or document a scoped `.trivyignore` / `--ignore-unfixed` policy if awaiting upstream fix.
2. **Run `.github/workflows/devsecops.yml` on GitHub Actions**:
   - Push `feat/devsecops-learning-lab` and verify all 5 stages end-to-end (plus one manual `workflow_dispatch` with `scan_juiceshop=true` to verify Juice Shop DAST detection).
3. **Archive the Feature**:
   - Once the image scan decision is resolved and CI is verified, run `/sdd-archive devsecops-learning-lab` to carry maintainer knowledge into project docs and archive the spec.
