# Graph2Video

Raw text -> DSPy knowledge graph -> validated scene order -> live Remotion video.

## Run
Backend (uses `OPENROUTER_API_KEY` read from `~/.zshrc` at start-up; the key is never stored in the repo):
```
cd backend && python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
./run.sh                       # DSPY_MODEL defaults to openrouter/openai/gpt-4o-mini
```
Without `DSPY_MODEL` the backend uses a deterministic Quicksort planner instead of an LLM.

Frontend:
```
cd frontend && npm install && npm run dev   # http://localhost:3000
```

## GEPA optimization (offline)
```
cd backend && eval "$(grep '^export OPENROUTER_API_KEY=' ~/.zshrc)" && DSPY_MODEL=openrouter/openai/gpt-4o-mini .venv/bin/python compile_gepa.py
```
Writes `compiled_orchestrator.json`, which the API loads automatically.

## Narration (browser speech + SSML)
`backend/narration.py` builds expressive SSML per scene (per-type tone, per-scene pitch/rate shift,
sentence contour, emphasis on key terms and pivot/pointer values, pauses). Browsers don't interpret
SSML, so `frontend/src/lib/ssml.ts` converts it into Web Speech utterances, and `narrator.ts` speaks
them in sync with the player. Scene durations are stretched to fit the estimated speech time.
