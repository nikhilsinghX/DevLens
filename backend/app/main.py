from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel

from app.analyzers.python_source import describe

app = FastAPI(title="DevLens", version="0.1.0")
SAMPLE = Path(__file__).parent / "samples" / "features.py"


class Analysis(BaseModel):
    lines: int
    functions: list[str]
    classes: int
    source: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/v1/sample")
def sample() -> Analysis:
    source = SAMPLE.read_text(encoding="utf-8")
    return Analysis(source=source, **describe(source))
