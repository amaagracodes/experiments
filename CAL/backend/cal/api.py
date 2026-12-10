"""HTTP API for the CAL simulator. Run: uvicorn cal.api:app --port 8100"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from cal import __version__

app = FastAPI(title="CAL", version=__version__)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3100", "http://127.0.0.1:3100"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {"ok": True}


@app.get("/api/info")
def info() -> dict:
    return {"name": "CAL", "version": __version__}
