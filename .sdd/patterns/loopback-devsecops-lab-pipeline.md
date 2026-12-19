# Pattern: Loopback-Isolated DevSecOps Lab & Unified Scanner Gate

## Problem

Hands-on security repositories often struggle with three conflicting goals:

1. Running deliberately vulnerable comparison targets alongside hardened apps safely on a developer's laptop without exposing ports to the local network.
2. Keeping local pre-commit checks, containerized scanners, and CI workflows synchronized without paid SaaS tools or duplicated rule definitions.
3. Enforcing strict runtime hardening (non-root users, read-only root filesystems, strict CSP without `'unsafe-inline'`, and zero CORS exposure) without making local development or DAST scanning brittle.

## Solution

Combine four architectural choices into a single repository layout:

1. **Loopback-Only Multi-Plane Docker Compose Network**: Bind all published ports exclusively to `127.0.0.1` on an isolated bridge network, keeping security scanners under an opt-in `profiles: ["scan"]` profile so normal startup stays lightweight.
2. **Same-Origin Reverse Proxy + External CSS**: Serve the SPA from `nginx/nginx-unprivileged` with external stylesheets and strict CSP (`style-src 'self'`, no `'unsafe-inline'`), forwarding `/api/*` to the backend via lazy Docker DNS resolution.
3. **Single Source of Truth for Security Rules**: Store Gitleaks, Semgrep, Ruff, and Biome rules in version-controlled config files reused identically by `.pre-commit-config.yaml`, `docker-compose.yml` scanner services, and GitHub Actions.
4. **Hardened Multi-Stage Runtime Images**: Separate runtime and dev/test dependencies, copy only production artifacts into minimal runtime stages, and use explicit numeric non-root UIDs with read-only root filesystems and minimal `tmpfs` mounts.

## Implementation

### 1. Loopback-Isolated Compose Services & Hardening

```yaml
services:
  python-api:
    image: lab-python-api:local
    ports:
      - "127.0.0.1:8000:8000"
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
    networks:
      - lab-net

  ts-web:
    image: lab-ts-web:local
    ports:
      - "127.0.0.1:3000:8080"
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
    networks:
      - lab-net
```

### 2. Strict-CSP Reverse Proxy with Explicit Upstream Host Header

Use lazy Docker DNS resolution and set an explicit upstream `Host` header to satisfy Semgrep rules and avoid startup races when the API container is still initializing:

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" always;

location /api/ {
    resolver 127.0.0.11 valid=30s;
    set $api_upstream http://python-api:8000;
    rewrite ^/api/(.*)$ /$1 break;
    proxy_pass $api_upstream;
    proxy_http_version 1.1;
    proxy_set_header Host python-api;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

### 3. Numeric Non-Root User & Minimal Runtime Stage

Prefer numeric `USER <uid>:<gid>` in Dockerfiles so Hadolint and container runtime policies verify non-root execution cleanly:

```dockerfile
COPY --chown=appuser:appuser app ./app
USER 10001:10001
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 4. Shared Rule Configs Across Local & CI

- Keep custom secret rules and narrow allowlists in `security/.gitleaks.toml`.
- Keep custom SAST rules in `security/semgrep-rules.yml`.
- Invoke the exact same configs from `.pre-commit-config.yaml`, `docker-compose.yml` (`profiles: ["scan"]`), `Makefile`, and `.github/workflows/devsecops.yml`.
- Write generated reports (`semgrep.sarif`, `zap-*.html`, SBOMs) to a Git-ignored `reports/` directory created with writable permissions for unprivileged scanner containers.

## Benefits

- **Safe local execution**: Deliberately vulnerable targets remain unreachable from LAN hosts.
- **Zero-cost reproducibility**: All security gates run with open-source containers and zero paid API tokens.
- **Local/CI parity**: Developers reproduce CI Secret, SAST, Hadolint, Trivy, and ZAP checks locally with a single `make scan-all` command.
- **Stronger baseline posture**: Strict CSP without `'unsafe-inline'`, explicit numeric non-root UIDs, and same-origin proxying eliminate entire classes of common DAST and linter alerts upfront.

## Evidence

- Verified clean local execution across unit/security suites (`pytest`: 10 passed, `vitest`: 8 passed), linters (`ruff check .`, `biome check src tests`), dependency audits (`pip-audit`, `npm audit`), and container runtime hardening (`Readonly=true`, `CapDrop=[ALL]`, `SecOpt=[no-new-privileges:true]`, numeric UIDs `10001:10001` and `101`).
- Verified all six baseline containerized scans passed with exit code `0`: Gitleaks (0 leaks across 9 commits), Semgrep (253 rules, 0 findings), Hadolint (0 findings), Trivy filesystem scan (0 `HIGH`/`CRITICAL`), OWASP ZAP API scan (`FAIL-NEW: 0, PASS: 119`), and OWASP ZAP web baseline scan (`FAIL-NEW: 0, PASS: 65`).
- Caveat noted during image-level Trivy scanning: upstream base images (`python:3.14-slim` bundled `setuptools 70.3.0` and Alpine `3.24.4` `busybox`/`ssl_client`) can still introduce unpatched CVEs even after `apt-get upgrade`/`apk upgrade`; pair this pattern with an explicit base-image CVE refresh or documented `.trivyignore` policy.
