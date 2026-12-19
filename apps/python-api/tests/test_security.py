from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_is_unauthenticated() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_openapi_schema_is_exposed() -> None:
    response = client.get("/openapi.json")
    assert response.status_code == 200
    body = response.json()
    assert body["openapi"].startswith("3.")
    assert "/notes/{note_id}" in body["paths"]
    assert "/notes/search" in body["paths"]


def test_security_headers_are_present() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert (
        response.headers["content-security-policy"]
        == "default-src 'none'; frame-ancestors 'none'"
    )
    assert response.headers["cache-control"] == "no-store"


def test_missing_or_unknown_user_returns_401() -> None:
    assert client.get("/notes/1").status_code == 401
    assert client.get("/notes/1", headers={"X-User": "mallory"}).status_code == 401
    assert client.post("/notes/search", json={"keyword": "Alice"}).status_code == 401
    assert (
        client.post(
            "/notes/search",
            headers={"X-User": "mallory"},
            json={"keyword": "Alice"},
        ).status_code
        == 401
    )


def test_owner_reads_note_without_secret_flag() -> None:
    response = client.get("/notes/1", headers={"X-User": "alice"})
    assert response.status_code == 200
    payload = response.json()
    assert set(payload.keys()) == {"id", "owner", "title"}
    assert "secret_flag" not in payload
    assert payload["id"] == 1
    assert payload["owner"] == "alice"


def test_bola_access_is_denied() -> None:
    response = client.get("/notes/2", headers={"X-User": "alice"})
    assert response.status_code == 403


def test_nonexistent_note_returns_404() -> None:
    response = client.get("/notes/999", headers={"X-User": "alice"})
    assert response.status_code == 404


def test_sqli_payload_returns_empty_result() -> None:
    response = client.post(
        "/notes/search",
        headers={"X-User": "alice"},
        json={"keyword": "' OR '1'='1"},
    )
    assert response.status_code == 200
    assert response.json() == []


def test_search_returns_only_current_users_notes() -> None:
    response = client.post(
        "/notes/search",
        headers={"X-User": "alice"},
        json={"keyword": "Note"},
    )
    assert response.status_code == 200
    results = response.json()
    assert len(results) == 1
    assert results[0]["owner"] == "alice"
    assert "secret_flag" not in results[0]


def test_search_keyword_validation_rejects_empty_missing_and_long() -> None:
    headers = {"X-User": "alice"}
    assert client.post("/notes/search", headers=headers, json={}).status_code == 422
    assert client.post("/notes/search", headers=headers, json={"keyword": ""}).status_code == 422
    assert (
        client.post("/notes/search", headers=headers, json={"keyword": "a" * 51}).status_code == 422
    )
