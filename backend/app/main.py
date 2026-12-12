"""HTTP layer. Kept thin on purpose: all logic lives in analyze.py so it can be tested
without starting a server."""

import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .analyze import analyze

app = FastAPI(title="VerseLab API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


class AnalyzeRequest(BaseModel):
    lyrics: str = Field(..., min_length=1, max_length=20_000)
    bpm: float | None = Field(None, gt=40, lt=220)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/analyze")
def analyze_verse(req: AnalyzeRequest):
    return analyze(req.lyrics, req.bpm)
