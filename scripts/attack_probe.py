"""Stdlib-only HTTP probe script for the local DevSecOps learning lab."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

DEFAULT_BASE_URL = "http://127.0.0.1:3000"
BODY_EXCERPT_LIMIT = 200


def build_opener(proxy_url: str | None = None) -> urllib.request.OpenerDirector:
    """Build a URL opener, routing HTTP/HTTPS through proxy_url when configured."""
    if proxy_url:
        handler = urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url})
        return urllib.request.build_opener(handler)
    return urllib.request.build_opener()


def probe(
    opener: urllib.request.OpenerDirector,
    label: str,
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, str] | None = None,
) -> None:
    """Execute one HTTP probe and print Japanese output without aborting on HTTP errors."""
    if not url.startswith(("http://", "https://")):
        raise ValueError(f"Only http:// and https:// schemes are permitted: {url}")
    print(f"\n=== {label} ===")
    print(f"リクエスト: {method} {url}")

    data = None
    request_headers = dict(headers) if headers else {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        request_headers.setdefault("Content-Type", "application/json")

    request = urllib.request.Request(  # noqa: S310 - scheme validated above
        url,
        data=data,
        headers=request_headers,
        method=method,
    )

    try:
        with opener.open(request, timeout=10) as response:
            body = response.read().decode("utf-8", errors="replace")
            csp = response.headers.get("Content-Security-Policy")
            print(f"ステータス: {response.status} {response.reason}")
            if csp is not None:
                print(f"CSP: {csp}")
            xcto = response.headers.get("X-Content-Type-Options")
            if xcto is not None:
                print(f"X-Content-Type-Options: {xcto}")
            xfo = response.headers.get("X-Frame-Options")
            if xfo is not None:
                print(f"X-Frame-Options: {xfo}")
            print(f"レスポンス本文 (先頭{BODY_EXCERPT_LIMIT}文字): {body[:BODY_EXCERPT_LIMIT]}")
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        print(f"HTTPエラー: {err.code} {err.reason}")
        print(f"レスポンス本文 (先頭{BODY_EXCERPT_LIMIT}文字): {body[:BODY_EXCERPT_LIMIT]}")


def main() -> None:
    """Run baseline security probes against the configured lab base URL."""
    base_url = os.environ.get("LAB_BASE_URL", DEFAULT_BASE_URL).rstrip("/")
    proxy_url = os.environ.get("BURP_PROXY") or None
    opener = build_opener(proxy_url)

    print(f"対象ベース URL: {base_url}")
    if proxy_url:
        print(f"使用プロキシ: {proxy_url}")

    probe(
        opener,
        "プローブ 1: SPA セキュリティヘッダと CSP の確認",
        f"{base_url}/",
        method="GET",
    )
    probe(
        opener,
        "プローブ 2: BOLA 防御の確認 (alice が bob のノート id=2 を要求)",
        f"{base_url}/api/notes/2",
        method="GET",
        headers={"X-User": "alice"},
    )
    probe(
        opener,
        "プローブ 3: SQL インジェクション防御の確認 (POST /api/notes/search)",
        f"{base_url}/api/notes/search",
        method="POST",
        headers={"X-User": "alice"},
        payload={"keyword": "' OR '1'='1"},
    )


if __name__ == "__main__":
    main()
