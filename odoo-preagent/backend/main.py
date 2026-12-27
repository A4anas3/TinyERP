"""TinyAI FastAPI entrypoint (Strands + Memory + Skills + LiteLLM + A2A + odoo-Auth RS256 JWKS)."""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

from security.jwt_auth import get_auth_config
from tinyerp.a2a.routes import a2a_router
from tinyerp.core.config.settings import settings
from tinyerp.core.database.mongodb import close_mongodb, init_mongodb
from tinyerp.erp.client import erp_reachable
from tinyerp.erp.routes import admin_erp_router, erp_router
from tinyerp.erp.store import erp_store
from tinyerp.skills.api.admin import router as skills_admin_router
from tinyerp.strands.api.routes import api_routes as tinyerp_router
from tinyerp.strands.models.factory import model_proxy_reachable
from tinyerp.whatsapp.bridge import bridge_online
from tinyerp.whatsapp.routes import whatsapp_router

logger = logging.getLogger("tinyerp")


@asynccontextmanager
async def lifespan(app: FastAPI):
    jwks_url, issuer = get_auth_config()
    logger.info("[TinyERP] Auth configured -> issuer=%s jwks=%s", issuer, jwks_url)
    if settings.mongo_uri:
        try:
            await init_mongodb()
            await erp_store.ensure_mongo_seeded()
        except Exception as exc:
            logger.warning("[TinyERP] MongoDB unavailable (%s). Chat history will not be stored.", type(exc).__name__)
    else:
        logger.info("[TinyERP] MONGO_URI not set: chat history list and skill registry are disabled.")
    yield
    try:
        await close_mongodb()
    except Exception:
        pass


app = FastAPI(title="TinyAI API", version="1.0.0", lifespan=lifespan)

default_origins = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
origins = [o.strip() for o in os.getenv("CORS_ORIGINS", default_origins).split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(a2a_router)
app.include_router(erp_router)
app.include_router(admin_erp_router)
app.include_router(tinyerp_router)
app.include_router(whatsapp_router)
app.include_router(skills_admin_router)


@app.get("/")
async def root():
    return {
        "service": "tinyai",
        "engine": "strands",
        "auth": "odoo-Auth RS256 JWKS",
        "agent_card": "/.well-known/agent.json",
        "a2a": "/a2a",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    """Liveness plus dependency state. Stays 200 so a down ERP or model does not restart this service."""
    erp, llm, whatsapp = await asyncio.gather(erp_reachable(), model_proxy_reachable(), bridge_online())
    return {
        "status": "ok",
        "service": "tinyai",
        "dependencies": {
            "erp": "up" if erp else "down",
            "llm": "up" if llm else "down",
            "whatsapp": "up" if whatsapp else "down",
        },
    }
