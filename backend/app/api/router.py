"""Versioned API router."""

from fastapi import APIRouter

from app.api.routes import alerts, auth, incidents, integrations, policies, system, users

api_router = APIRouter()
api_router.include_router(system.router)
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(integrations.router)
api_router.include_router(alerts.router)
api_router.include_router(incidents.router)
api_router.include_router(policies.router)
