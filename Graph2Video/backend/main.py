"""FastAPI app. Run: ./run.sh  (or: uvicorn main:app --port 8000)

Two-step flow used by the UI:
  POST /api/graph-stream  text + params -> status/warning/graph events (DSPy graph only)
  POST /api/video-stream  graph + params -> scene events for the Remotion player
POST /api/generate-stream does both in one call (original spec endpoint).
"""
import json
import os
from typing import AsyncIterator, Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from orchestrator import (ALLOWED_MODELS, DEFAULT_MODEL, CourseGraphPlan, apply_durations, build_edges,
                          configure_lm, generate_plan, topological_sort, validate_plan)

app = FastAPI(title="Graph2Video")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)
LLM_ENABLED = configure_lm()


class GraphParams(BaseModel):
    planner: Literal["dspy", "fallback"] = "dspy"
    model: str = Field(default_factory=lambda: os.getenv("DSPY_MODEL", DEFAULT_MODEL))
    temperature: float = Field(0.3, ge=0.0, le=1.5)
    max_scenes: int = Field(12, ge=3, le=24)
    repair_attempts: int = Field(1, ge=0, le=3)


class VideoParams(BaseModel):
    frames_per_word: int = Field(12, ge=4, le=30)
    min_frames: int = Field(60, ge=15, le=300)
    narration: bool = True  # attach SSML and size scenes for browser speech
    speech_rate: float = Field(1.0, ge=0.5, le=2.0)


class GraphRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    params: GraphParams = Field(default_factory=GraphParams)
    video: VideoParams = Field(default_factory=VideoParams)


class VideoRequest(BaseModel):
    graph: CourseGraphPlan
    video: VideoParams = Field(default_factory=VideoParams)


class GenerateRequest(GraphRequest):
    pass


def _line(obj: dict) -> str:
    return json.dumps(obj) + "\n"


def _graph_event(plan: CourseGraphPlan) -> str:
    return _line({"type": "graph", "data": plan.model_dump()})


@app.get("/api/health")
def health():
    return {"ok": True, "llm": LLM_ENABLED}


@app.get("/api/options")
def options():
    return {"llm": LLM_ENABLED, "models": ALLOWED_MODELS,
            "default_model": os.getenv("DSPY_MODEL", DEFAULT_MODEL)}


async def _graph_events(req: GraphRequest, out: list) -> AsyncIterator[str]:
    """Yield status/warning events; append the final plan to `out` (or nothing on error)."""
    p = req.params
    use_llm = p.planner == "dspy" and LLM_ENABLED
    if p.planner == "dspy" and not LLM_ENABLED:
        yield _line({"type": "warning", "issues": ["No LLM configured on the server; using the deterministic planner."]})
    if use_llm and p.model not in ALLOWED_MODELS:
        yield _line({"type": "error", "message": f"Model '{p.model}' is not allowed."})
        return
    yield _line({"type": "status", "stage": "Extracting Graph"})
    plan, source = await run_in_threadpool(generate_plan, req.text, use_llm, p.model, p.temperature, p.max_scenes)
    yield _line({"type": "status", "stage": "Validating Order", "source": source})
    issues = validate_plan(plan, req.text)
    for _ in range(p.repair_attempts if source == "dspy" else 0):
        if not issues:
            break
        # Repair attempt: feed the validator's feedback back into the prompt.
        hint = ("\n\n[Reviewer feedback on a previous draft of this lesson plan; fix all of it]: "
                + "; ".join(issues[:10]))
        plan, source = await run_in_threadpool(generate_plan, req.text + hint, use_llm, p.model,
                                               p.temperature, p.max_scenes)
        issues = validate_plan(plan, req.text)
    if issues:
        try:
            topological_sort(plan.nodes)
        except ValueError as e:
            yield _line({"type": "error", "message": f"Invalid plan: {e}", "issues": issues})
            return
        # Order is valid; state-continuity problems are surfaced but do not block playback.
        yield _line({"type": "warning", "issues": issues})
    v = req.video
    out.append(apply_durations(plan, v.frames_per_word, v.min_frames, v.speech_rate if v.narration else None))


def _scene_events(plan: CourseGraphPlan) -> AsyncIterator[str]:
    async def gen():
        yield _line({"type": "status", "stage": "Streaming Scenes"})
        for node in plan.nodes:
            yield _line({"type": "scene", "data": node.model_dump()})
        yield _line({"type": "status", "stage": "Ready"})
        yield _line({"type": "done"})
    return gen()


def _stream(gen) -> StreamingResponse:
    async def safe():
        try:
            async for chunk in gen:
                yield chunk
        except Exception as e:  # surface pipeline failures to the UI
            yield _line({"type": "error", "message": f"{type(e).__name__}: {e}"})
    return StreamingResponse(safe(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/api/graph-stream")
async def graph_stream(req: GraphRequest):
    async def gen():
        out: list = []
        async for e in _graph_events(req, out):
            yield e
        if out:
            yield _graph_event(out[0])
            yield _line({"type": "status", "stage": "Graph Ready"})
            yield _line({"type": "done"})
    return _stream(gen())


@app.post("/api/video-stream")
async def video_stream(req: VideoRequest):
    async def gen():
        yield _line({"type": "status", "stage": "Validating Order"})
        ordered = topological_sort(req.graph.nodes)  # raises -> error event
        plan = apply_durations(
            CourseGraphPlan(course_topic=req.graph.course_topic, nodes=ordered, edges=build_edges(ordered)),
            req.video.frames_per_word, req.video.min_frames,
            req.video.speech_rate if req.video.narration else None)
        async for e in _scene_events(plan):
            yield e
    return _stream(gen())


@app.post("/api/generate-stream")
async def generate_stream(req: GenerateRequest):
    async def gen():
        out: list = []
        async for e in _graph_events(req, out):
            yield e
        if out:
            yield _graph_event(out[0])
            async for e in _scene_events(out[0]):
                yield e
    return _stream(gen())
