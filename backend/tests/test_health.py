"""Health endpoint and API foundation tests."""

from fastapi.testclient import TestClient


def test_health_returns_valid_json(client: TestClient) -> None:
    response = client.get("/api/system/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "Automated Incident Response System"
    assert payload["version"] == "0.1.0"
    assert payload["environment"] == "testing"
    assert payload["status"] in {"ok", "degraded"}
    assert payload["components"]["api"]["status"] == "ok"
    assert payload["components"]["database"]["status"] in {"ok", "unavailable"}
    assert "CHANGE_ME" not in response.text
    assert "-not-a-real-password" not in response.text


def test_health_returns_request_id(client: TestClient) -> None:
    supplied = "phase1-test-request"
    response = client.get("/api/system/health", headers={"X-Request-ID": supplied})

    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == supplied
    assert response.json()["timestamp"].endswith("Z")


def test_cors_allows_configured_origin(client: TestClient) -> None:
    response = client.options(
        "/api/system/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_unknown_route_uses_error_envelope(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    payload = response.json()
    assert payload["error"]["code"] == "http_error"
    assert payload["error"]["request_id"]
