"""Response policy shared by desktop and private staging."""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def protect_responses(app: FastAPI):
    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError):
        # Validation inputs can contain pasted credentials, prompts or source.
        return JSONResponse(
            {
                "detail": "Invalid request. Check the required fields and supported values."
            },
            422,
        )

    @app.middleware("http")
    async def private(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response
