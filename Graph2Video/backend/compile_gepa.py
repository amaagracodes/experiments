"""Offline optimization: DSPY_MODEL=openai/gpt-4o-mini [DSPY_REFLECTION_MODEL=...] python compile_gepa.py"""
import os

import dspy

from eval_and_optimize import load_examples, validate_scene_order
from orchestrator import COMPILED_PATH, CourseOrchestrator, configure_lm


def main() -> None:
    if not configure_lm():
        raise SystemExit("Set DSPY_MODEL (and the provider API key env var) before compiling.")
    reflection = dspy.LM(os.getenv("DSPY_REFLECTION_MODEL", os.environ["DSPY_MODEL"]), temperature=1.0, max_tokens=16000)
    examples = load_examples()
    train, val = examples[::2], examples[1::2]  # both splits mix subjects
    gepa = dspy.GEPA(metric=validate_scene_order, auto="light", reflection_lm=reflection,
                     num_threads=4, track_stats=True)
    compiled = gepa.compile(CourseOrchestrator(), trainset=train, valset=val)
    compiled.save(str(COMPILED_PATH))
    print(f"Saved {COMPILED_PATH}")


if __name__ == "__main__":
    main()
