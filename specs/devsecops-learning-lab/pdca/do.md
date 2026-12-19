# PDCA — Do Log (`devsecops-learning-lab`)

## Wave 1 — Tasks 1.1, 1.2, 2.1, 3.1, 4.1 (GO)

- **Branch**: `feat/devsecops-learning-lab`
- **Execution mode**: Sequential fallback (host mise/Rancher Desktop binaries required sandbox bypass for `node`/`npm`/`uv`, so tasks ran directly in disjoint boundaries without git worktree fan-out).
- **Selected runtimes**: Python `3.14` (`3.14.11` on host), Node `26` (`v26.15.1` on host).
- **Verification & PROVE evidence**:
  - `1.1`: `git check-ignore -v reports/zap-ts-web.html` → `.gitignore:160:reports/`; `README.md` and `docs/threat-model.md` authored in Japanese without contiguous `LAB_SECRET_` + 16-char token literals.
  - `1.2`: AST import check confirmed stdlib-only (`__future__`, `json`, `os`, `urllib.error`, `urllib.request`); added explicit `http://`/`https://` scheme guard for Ruff `S310`; mocked unit checks confirmed `BURP_PROXY` `ProxyHandler`, `LAB_BASE_URL` override, and `HTTPError` catch-and-continue with 200-char excerpt; `ruff check` passed. Live 3-probe check deferred to `5.3`.
  - `2.1`: `uv venv .venv --python 3.14 && uv pip install -r requirements-dev.txt` succeeded; `.venv/bin/pip-audit -r requirements.txt` exited `0` (`No known vulnerabilities found`).
  - `3.1`: Upgraded `vitest` to 5.x (with matching `vite`/`@vitejs/plugin-react`) to clear transitive `tinypool` critical and `@vitest/mocker` moderate vulnerabilities; `npm ci --ignore-scripts` exited `0`; `npm audit --audit-level=high` and `npm audit --omit=dev --audit-level=high` reported `found 0 vulnerabilities`. Fixed `biome.json` (`noBlankTarget` placed under `security` for Biome `2.6.11`).
  - `4.1`: `security/.gitleaks.toml` parsed via `tomllib` (`lab-custom-api-token`, narrow allowlist `^reports/` and `^specs/devsecops\.md$`); `security/semgrep-rules.yml` parsed via YAML (5 `ERROR` rules with Japanese messages). Live scanner runs deferred to `5.3`.
