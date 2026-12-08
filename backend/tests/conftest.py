"""Shared pytest fixtures and test environment isolation."""

import os

os.environ["ENVIRONMENT"] = "testing"
os.environ["LOG_LEVEL"] = "WARNING"
os.environ["CORS_ORIGINS"] = '["http://localhost:3000"]'
os.environ["DATABASE_URL"] = (
    "postgresql+psycopg://air_test:not-a-real-password@127.0.0.1:5432/air_system_test"
)
os.environ["DATABASE_CONNECT_TIMEOUT_SECONDS"] = "1"

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings

get_settings.cache_clear()


@pytest.fixture(scope="session")
def client() -> TestClient:
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
