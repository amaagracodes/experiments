#!/usr/bin/env zsh
# Loads only the OpenRouter key from ~/.zshrc (never copied into the repo).
cd "${0:A:h}"
eval "$(grep '^export OPENROUTER_API_KEY=' ~/.zshrc)"
export DSPY_MODEL="${DSPY_MODEL:-openrouter/openai/gpt-4o-mini}"
exec .venv/bin/uvicorn main:app --port 8000 "$@"
