"""OpenAPI and configuration tests."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings


def test_swagger_documentation_is_available(client: TestClient) -> None:
    response = client.get("/docs")

    assert response.status_code == 200
    assert "swagger-ui" in response.text.lower()


def test_openapi_contains_versioned_health_endpoint(client: TestClient) -> None:
    response = client.get("/openapi.json")

    assert response.status_code == 200
    schema = response.json()
    assert schema["info"]["title"] == "Automated Incident Response System"
    assert "/api/system/health" in schema["paths"]
    assert "get" in schema["paths"]["/api/system/health"]


def test_database_url_requires_psycopg_driver() -> None:
    with pytest.raises(ValidationError):
        Settings(database_url="sqlite:///./test.db")


def test_cors_origins_accept_comma_separated_values() -> None:
    settings = Settings(
        cors_origins="http://localhost:3000, http://127.0.0.1:3000",
        database_url="postgresql+psycopg://user:pass@localhost:5432/db",
    )

    assert settings.cors_origins == [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]


def test_production_rejects_wildcard_cors_and_placeholder_password() -> None:
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            cors_origins=["*"],
            database_url="postgresql+psycopg://air_user:secret@localhost:5432/air_system",
        )

    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            database_url="postgresql+psycopg://air_user:CHANGE_ME@localhost:5432/air_system",
        )
