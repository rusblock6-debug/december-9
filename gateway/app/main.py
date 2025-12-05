"""Entrypoint for the API gateway."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import StreamingResponse

from app.api.routes import api_router
from app.core.config import get_settings
from app.services.http_client import lifespan as http_client_lifespan, get_client, object_service

settings = get_settings()


def create_app() -> FastAPI:
    app = FastAPI(title=settings.app_name, debug=settings.debug, lifespan=http_client_lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"]
    )
    app.include_router(api_router)
    
    @app.get("/static/{path:path}")
    async def proxy_static(path: str):
        client = await get_client()
        # Note: object_service usually adds /api, but for static we need clean base url
        # Assuming object_service returns http://object-service:8000/api/v1...
        # We need to construct URL manually or fix helper.
        # Let's check http_client.py
        url = f"http://dashboard-object-service:8000/static/{path}" 
        req = client.build_request("GET", url)
        r = await client.send(req, stream=True)
        return StreamingResponse(r.aiter_raw(), background=r.aclose)
    
    # Debug routes
    for route in app.routes:
        if hasattr(route, "methods"):
             print(f"Gateway Route: {route.path} methods={route.methods}")
        else:
             print(f"Gateway Route: {route.path}")
             
    return app


app = create_app()

