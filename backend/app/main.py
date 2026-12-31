from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel

from app.analyzers.python_source import describe
from app.api.v1.repositories import router
from app.privacy import protect_responses
from app.services.analysis import parse_file

app = FastAPI(title="DevLens", version="1.0.0")
app.include_router(router)
protect_responses(app)
SAMPLE = Path(__file__).parent / "samples" / "features.py"


class Analysis(BaseModel):
    lines: int
    functions: list[str]
    classes: int
    source: str
    report: dict


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/v1/sample")
def sample() -> Analysis:
    source = SAMPLE.read_text(encoding="utf-8")
    return Analysis(source=source, report=parse_file(source), **describe(source))
