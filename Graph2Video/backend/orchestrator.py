"""Pedagogical orchestration: any educational text -> knowledge graph -> ordered, validated scenes.

Stage 1 (ExtractConceptGraph): learning objectives + atomic knowledge units, each with a
         pedagogical kind and real prerequisite dependencies (a DAG, not just a chain).
Stage 2 (CompileSceneProps):   picks a visual component per unit and fills its props.
Then deterministic Python: durations, topological sort, structural + pedagogical validation.
"""
from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from pathlib import Path
from typing import Literal, Optional

import dspy
from pydantic import BaseModel, Field

FPS = 30
COMPILED_PATH = Path(__file__).parent / "compiled_orchestrator.json"

ComponentType = Literal[
    "TitleCard",      # hook / course intro: heading + subtitle
    "ConceptCard",    # one idea explained with 2-4 short bullets
    "Definition",     # term + definition + concrete example
    "Comparison",     # 2-3 columns of contrasting options
    "ProcessFlow",    # ordered steps with one active step
    "KeyStats",       # 1-3 headline numbers with labels
    "QuizCheck",      # retrieval practice: question, options, answer
    "Recap",          # key takeaways
    "ArrayPartition", # algorithm visual: integer array with pivot/pointers
    "CodeStep",       # source code with highlighted line
]
ConceptKind = Literal["hook", "concept", "definition", "comparison", "process", "data",
                      "example", "algorithm_step", "code", "check", "recap"]


# --------------------------------------------------------------------------- #
# Shared data contract (mirrored in frontend/src/types.ts)
# --------------------------------------------------------------------------- #
class Column(BaseModel):
    title: str
    points: list[str] = Field(default_factory=list)


class Stat(BaseModel):
    value: str  # e.g. "25-40", "3.2%", "$12"
    label: str


class SceneState(BaseModel):
    """Props for every component; each component reads only its own fields."""

    caption: str = ""                                     # all: one-line on-screen takeaway
    subtitle: Optional[str] = None                        # TitleCard
    bullets: list[str] = Field(default_factory=list)      # ConceptCard, Recap
    term: Optional[str] = None                            # Definition
    definition: Optional[str] = None                      # Definition
    example: Optional[str] = None                         # Definition, ConceptCard
    columns: list[Column] = Field(default_factory=list)   # Comparison
    steps: list[str] = Field(default_factory=list)        # ProcessFlow
    active_step: Optional[int] = None                     # ProcessFlow (0-based)
    stats: list[Stat] = Field(default_factory=list)       # KeyStats
    question: Optional[str] = None                        # QuizCheck
    options: list[str] = Field(default_factory=list)      # QuizCheck
    answer_index: Optional[int] = None                    # QuizCheck (0-based)
    array: list[int] = Field(default_factory=list)        # ArrayPartition
    pivot_index: Optional[int] = None                     # ArrayPartition
    left_pointer: Optional[int] = None                    # ArrayPartition
    right_pointer: Optional[int] = None                   # ArrayPartition
    code: Optional[str] = None                            # CodeStep
    code_line: int = 1                                    # CodeStep (1-based)


class SceneNode(BaseModel):
    node_id: str
    title: str
    prerequisite_ids: list[str] = Field(default_factory=list)
    component_type: ComponentType = "ConceptCard"
    duration_in_frames: int = 90
    narration: str
    state: SceneState = Field(default_factory=SceneState)
    ssml: Optional[str] = None  # expressive narration markup, filled at video time


class GraphEdge(BaseModel):
    source: str
    target: str
    relation: str = "NEXT_STEP"


class CourseGraphPlan(BaseModel):
    course_topic: str
    learning_objectives: list[str] = Field(default_factory=list)
    nodes: list[SceneNode]
    edges: list[GraphEdge]


class ConceptUnit(BaseModel):
    """Stage-1 output: one atomic knowledge unit."""

    node_id: str
    title: str
    kind: ConceptKind
    prerequisite_ids: list[str] = Field(default_factory=list)
    key_points: list[str] = Field(default_factory=list)
    narration: str


# --------------------------------------------------------------------------- #
# DSPy signatures and module
# --------------------------------------------------------------------------- #
class ExtractConceptGraph(dspy.Signature):
    """Design a short teaching video from any educational text by building a knowledge graph.

    1. Write 2-4 measurable learning objectives ("Explain...", "Choose...", "Apply...").
    2. Split the content into atomic knowledge units: one idea per unit, ordered from
       foundations to applications. Start with a 'hook' unit that motivates the topic and end
       with a 'recap' unit. For lessons with 6+ units, add one 'check' unit (a retrieval-practice
       question) after the core ideas.
    3. Give each unit a pedagogical kind. Use 'algorithm_step' or 'code' ONLY when the text
       is about an algorithm with concrete data or code; never invent arrays for other topics.
    4. prerequisite_ids lists the units a learner must understand first. Reference only earlier
       node_ids, keep the graph acyclic, and prefer true conceptual dependencies over a plain
       chain. Every unit except the hook needs at least one prerequisite.
    5. narration: 1-3 conversational sentences (15-50 words) spoken over the scene, grounded in
       the source text. key_points: 2-4 short phrases (max 8 words) with the facts to show.
    """

    text: str = dspy.InputField(desc="Raw educational content on any subject")
    max_concepts: int = dspy.InputField(desc="Upper bound on the number of units")
    course_topic: str = dspy.OutputField()
    learning_objectives: list[str] = dspy.OutputField()
    concepts: list[ConceptUnit] = dspy.OutputField(desc="Ordered units, at most max_concepts")


class CompileSceneProps(dspy.Signature):
    """Turn knowledge units into renderable video scenes, one per unit, same order.

    Keep node_id, title, prerequisite_ids and narration unchanged. Pick the component that best
    shows the unit and fill ONLY that component's state fields (plus caption):
      hook -> TitleCard (subtitle)
      concept / example -> ConceptCard (bullets 2-4, optional example)
      definition -> Definition (term, definition, example)
      comparison -> Comparison (columns: 2-3, each with title and 2-4 points)
      process -> ProcessFlow (steps 3-6 short labels, active_step = step this scene stresses)
      data -> KeyStats (stats 1-3 with value + label taken from the text)
      check -> QuizCheck (question, 3-4 options, answer_index)
      recap -> Recap (bullets 3-5 takeaways)
      algorithm_step -> ArrayPartition (full integer array, valid pivot/left/right indices or null)
      code -> CodeStep (code, 1-based code_line)
    Bullets and options must be short (max 10 words). Use only facts present in the units.
    Set duration_in_frames to 90.
    """

    course_topic: str = dspy.InputField()
    concepts: list[ConceptUnit] = dspy.InputField()
    nodes: list[SceneNode] = dspy.OutputField(desc="One scene per unit, same order")


class CourseOrchestrator(dspy.Module):
    def __init__(self) -> None:
        super().__init__()
        self.extract = dspy.ChainOfThought(ExtractConceptGraph)
        self.compile_scenes = dspy.ChainOfThought(CompileSceneProps)

    def forward(self, text: str, max_concepts: int = 12) -> dspy.Prediction:
        s1 = self.extract(text=text, max_concepts=max_concepts)
        s2 = self.compile_scenes(course_topic=s1.course_topic, concepts=s1.concepts)
        plan = build_plan(s1.course_topic, s2.nodes, s1.learning_objectives)
        return dspy.Prediction(plan=plan)


# --------------------------------------------------------------------------- #
# Deterministic post-processing
# --------------------------------------------------------------------------- #
def estimate_duration(narration: str, frames_per_word: int = 12, min_frames: int = 60) -> int:
    """V1 (no TTS): max(min_frames, word_count * frames_per_word) frames at 30 FPS."""
    return max(min_frames, len(narration.split()) * frames_per_word)


def apply_durations(plan: CourseGraphPlan, frames_per_word: int, min_frames: int,
                    speech_rate: float | None = None) -> CourseGraphPlan:
    """Set durations from word count; with speech_rate, also attach SSML and make sure each
    scene is long enough for the browser to speak it."""
    from narration import build_ssml, speech_frames

    nodes = []
    for i, n in enumerate(plan.nodes):
        frames = estimate_duration(n.narration, frames_per_word, min_frames)
        update = {"duration_in_frames": frames}
        if speech_rate:
            ssml, segs = build_ssml(n, i)
            update = {"ssml": ssml, "duration_in_frames": max(frames, speech_frames(segs, speech_rate) + 15)}
        nodes.append(n.model_copy(update=update))
    return plan.model_copy(update={"nodes": nodes})


def topological_sort(nodes: list[SceneNode]) -> list[SceneNode]:
    """Stable Kahn sort. Raises ValueError on unknown prerequisites, duplicates or cycles."""
    by_id: dict[str, SceneNode] = {}
    for n in nodes:
        if n.node_id in by_id:
            raise ValueError(f"duplicate node_id '{n.node_id}'")
        by_id[n.node_id] = n
    indeg = {i: 0 for i in by_id}
    children: dict[str, list[str]] = defaultdict(list)
    for n in nodes:
        for p in dict.fromkeys(n.prerequisite_ids):
            if p not in by_id:
                raise ValueError(f"node '{n.node_id}' has unknown prerequisite '{p}'")
            if p == n.node_id:
                raise ValueError(f"node '{p}' lists itself as a prerequisite")
            indeg[n.node_id] += 1
            children[p].append(n.node_id)
    order = {n.node_id: i for i, n in enumerate(nodes)}
    ready = sorted((i for i, d in indeg.items() if d == 0), key=order.get)
    out: list[SceneNode] = []
    while ready:
        cur = ready.pop(0)
        out.append(by_id[cur])
        for c in children[cur]:
            indeg[c] -= 1
            if indeg[c] == 0:
                ready.append(c)
        ready.sort(key=order.get)
    if len(out) != len(nodes):
        stuck = sorted(i for i, d in indeg.items() if d > 0)
        raise ValueError(f"prerequisite cycle among: {', '.join(stuck)}")
    return out


def check_scene_props(ordered: list[SceneNode]) -> list[str]:
    """Structural problems that make a scene render badly. Input must be topologically ordered."""
    issues: list[str] = []
    last_array: Optional[list[int]] = None
    for n in ordered:
        s, c, nid = n.state, n.component_type, n.node_id
        if c == "ArrayPartition":
            if not s.array:
                issues.append(f"{nid}: ArrayPartition requires a non-empty integer array")
            for name in ("pivot_index", "left_pointer", "right_pointer"):
                v = getattr(s, name)
                if v is not None and not (0 <= v < len(s.array)):
                    issues.append(f"{nid}: {name}={v} is outside array of length {len(s.array)}")
            if last_array and s.array and len(last_array) == len(s.array) and Counter(last_array) != Counter(s.array):
                issues.append(f"{nid}: array {s.array} changes the elements of the previous array {last_array}; "
                              "algorithm steps may only reorder elements")
            last_array = s.array or last_array
        elif c == "CodeStep":
            if not s.code:
                issues.append(f"{nid}: CodeStep requires code")
            elif not (1 <= s.code_line <= s.code.count("\n") + 1):
                issues.append(f"{nid}: code_line {s.code_line} is outside the code")
        elif c in ("ConceptCard", "Recap") and not s.bullets:
            issues.append(f"{nid}: {c} requires bullets")
        elif c == "Definition" and not (s.term and s.definition):
            issues.append(f"{nid}: Definition requires term and definition")
        elif c == "Comparison" and len(s.columns) < 2:
            issues.append(f"{nid}: Comparison requires at least 2 columns")
        elif c == "ProcessFlow":
            if len(s.steps) < 2:
                issues.append(f"{nid}: ProcessFlow requires at least 2 steps")
            elif s.active_step is not None and not (0 <= s.active_step < len(s.steps)):
                issues.append(f"{nid}: active_step {s.active_step} is outside steps")
        elif c == "KeyStats" and not s.stats:
            issues.append(f"{nid}: KeyStats requires stats")
        elif c == "QuizCheck":
            if not s.question or len(s.options) < 2:
                issues.append(f"{nid}: QuizCheck requires a question and at least 2 options")
            elif s.answer_index is None or not (0 <= s.answer_index < len(s.options)):
                issues.append(f"{nid}: QuizCheck answer_index must point at one of the options")
    return issues


def check_pedagogy(ordered: list[SceneNode], source_text: str = "") -> list[str]:
    """Learning-design feedback (soft). Used for warnings and as GEPA textual feedback."""
    issues: list[str] = []
    if not ordered:
        return ["The plan has no scenes."]
    n = len(ordered)
    if ordered[0].component_type != "TitleCard":
        issues.append("Start with a TitleCard hook that motivates the topic.")
    if n >= 4 and ordered[-1].component_type != "Recap":
        issues.append("End with a Recap scene that lists the key takeaways.")
    if n >= 6 and not any(x.component_type == "QuizCheck" for x in ordered):
        issues.append("Add one QuizCheck scene for retrieval practice after the core ideas.")
    roots = [x.node_id for x in ordered if not x.prerequisite_ids]
    if len(roots) > 1:
        issues.append(f"Only the hook should have no prerequisites; also roots: {', '.join(roots[1:])}.")
    counts = Counter(x.component_type for x in ordered)
    top, top_n = counts.most_common(1)[0]
    if n >= 5 and top_n / n > 0.6 and top not in ("ArrayPartition",):
        issues.append(f"{top_n} of {n} scenes use {top}; vary the visuals to match each unit's kind.")
    has_numbers = bool(re.search(r"\[\s*-?\d+(\s*,\s*-?\d+){2,}\s*\]", source_text))
    if source_text and not has_numbers and counts.get("ArrayPartition"):
        issues.append("ArrayPartition is used but the source has no integer array; use a non-algorithm component.")
    bad_ids = [x.node_id for x in ordered if not re.fullmatch(r"[a-z][a-z0-9_]{2,40}", x.node_id)]
    if bad_ids:
        issues.append(f"Use descriptive snake_case node_ids (e.g. 'target_audience'), not: {', '.join(bad_ids[:4])}.")
    if n >= 6 and all(len(x.prerequisite_ids) <= 1 for x in ordered) and \
            all(ordered[i].prerequisite_ids == [ordered[i - 1].node_id] for i in range(1, n)):
        issues.append("The graph is a plain chain; link each unit to the units it actually depends on "
                      "(e.g. a recap or quiz depends on several earlier ideas, parallel ideas share a parent).")
    for x in ordered:
        st = x.state
        if x.component_type == "KeyStats" and not any(re.search(r"\d", v.value) for v in st.stats):
            issues.append(f"{x.node_id}: KeyStats values must be numbers from the source; use ConceptCard for named metrics.")
        if x.component_type == "QuizCheck" and st.question and re.search(r"\b(two|three|both|all)\b", st.question, re.I):
            issues.append(f"{x.node_id}: QuizCheck must have exactly one correct option; ask a single-answer question.")
    for x in ordered:
        words = len(x.narration.split())
        if words < 8 or words > 70:
            issues.append(f"{x.node_id}: narration has {words} words; keep it to 15-50 words.")
        long = [b for b in x.state.bullets + x.state.options if len(b.split()) > 12]
        if long:
            issues.append(f"{x.node_id}: shorten on-screen text (max 10 words): '{long[0][:60]}'.")
    return issues


def build_edges(ordered: list[SceneNode]) -> list[GraphEdge]:
    edges: list[GraphEdge] = []
    for i, n in enumerate(ordered):
        for p in dict.fromkeys(n.prerequisite_ids):
            immediate = i > 0 and ordered[i - 1].node_id == p
            edges.append(GraphEdge(source=p, target=n.node_id,
                                   relation="NEXT_STEP" if immediate else "PREREQUISITE"))
    return edges


def build_plan(course_topic: str, nodes: list[SceneNode], objectives: Optional[list[str]] = None) -> CourseGraphPlan:
    """Set durations, topologically sort, derive edges. Does not raise on continuity issues."""
    fixed = [  # blank prerequisite ids are an LLM artifact for "no prerequisite"
        n.model_copy(update={"duration_in_frames": estimate_duration(n.narration),
                             "prerequisite_ids": [p for p in n.prerequisite_ids if p.strip()]})
        for n in nodes
    ]
    ordered = topological_sort(fixed)
    return CourseGraphPlan(course_topic=course_topic, learning_objectives=objectives or [],
                           nodes=ordered, edges=build_edges(ordered))


def validate_plan(plan: CourseGraphPlan, source_text: str = "") -> list[str]:
    """All issues: DAG errors first, then scene-prop problems, then pedagogy feedback."""
    try:
        ordered = topological_sort(plan.nodes)
    except ValueError as e:
        return [str(e)]
    return check_scene_props(ordered) + check_pedagogy(ordered, source_text)


# --------------------------------------------------------------------------- #
# Offline fallback (no LLM configured): deterministic quicksort planner
# --------------------------------------------------------------------------- #
QUICKSORT_CODE = """def quicksort(a, lo, hi):
    if lo < hi:
        p = partition(a, lo, hi)
        quicksort(a, lo, p - 1)
        quicksort(a, p + 1, hi)

def partition(a, lo, hi):
    pivot = a[hi]
    i = lo
    for j in range(lo, hi):
        if a[j] < pivot:
            a[i], a[j] = a[j], a[i]
            i += 1
    a[i], a[hi] = a[hi], a[i]
    return i"""


def _parse_array(text: str) -> list[int]:
    m = re.search(r"\[\s*(-?\d+(?:\s*,\s*-?\d+){2,})\s*\]", text)
    arr = [int(x) for x in re.findall(r"-?\d+", m.group(1))] if m else [5, 3, 8, 1, 9, 4, 2]
    return arr[:10]


def fallback_plan(text: str) -> CourseGraphPlan:
    arr = _parse_array(text)
    nodes: list[SceneNode] = []

    def add(node_id, title, prereqs, ctype, narration, **state):
        nodes.append(SceneNode(
            node_id=node_id, title=title, prerequisite_ids=prereqs, component_type=ctype,
            narration=narration, state=SceneState(code=QUICKSORT_CODE, **state)))
        return node_id

    intro = add("qs_intro", "Introduction & Array Setup", [], "TitleCard",
                "Let's sort this unsorted array using Quicksort.",
                array=list(arr), code_line=1, caption="Initial unsorted array")
    counter = 0
    recursion_shown = False

    def partition(lo: int, hi: int, parent: str) -> None:
        nonlocal counter, recursion_shown
        if lo >= hi:
            return
        counter += 1
        k = counter
        pivot = arr[hi]
        pid = add(f"qs_pivot_{k}", f"Pivot {pivot} (range {lo}-{hi})", [parent], "ArrayPartition",
                  f"For positions {lo} to {hi}, we pick the last element, {pivot}, as our pivot.",
                  array=list(arr), pivot_index=hi, left_pointer=lo,
                  right_pointer=max(lo, hi - 1), code_line=8, caption=f"Pivot = {pivot} (index {hi})")
        i = lo
        for j in range(lo, hi):
            if arr[j] < pivot:
                arr[i], arr[j] = arr[j], arr[i]
                i += 1
        arr[i], arr[hi] = arr[hi], arr[i]
        did = add(f"qs_place_{k}", f"Place pivot {pivot} at index {i}", [pid], "ArrayPartition",
                  f"Smaller elements move left, larger move right, and {pivot} lands at index {i}, its final position.",
                  array=list(arr), pivot_index=i, left_pointer=lo, right_pointer=hi,
                  code_line=13, caption=f"{pivot} is in its final position")
        last = did
        if not recursion_shown:
            recursion_shown = True
            last = add("qs_recurse", "Recurse on Both Sides", [did], "CodeStep",
                       "Now quicksort calls itself on the left part and on the right part.",
                       array=list(arr), code_line=4, caption="Recursive calls on each side")
        partition(lo, i - 1, last)
        partition(i + 1, hi, last)

    partition(0, len(arr) - 1, intro)
    add("qs_done", "Sorted Result", [nodes[-1].node_id], "ArrayPartition",
        "Every pivot is in its final position, so the whole array is sorted.",
        array=list(arr), code_line=5, caption="Sorted array")
    add("qs_recap", "Recap", ["qs_done"], "Recap",
        "Quicksort picks a pivot, partitions around it, and recurses on both sides until every part is sorted.",
        bullets=["Pick a pivot", "Partition: smaller left, larger right", "Pivot lands in its final spot",
                 "Recurse on both sides"], caption="Key takeaways")
    return build_plan("Quicksort Algorithm", nodes)


# --------------------------------------------------------------------------- #
# Entry point used by the API
# --------------------------------------------------------------------------- #
DEFAULT_MODEL = "openrouter/openai/gpt-4o-mini"
# Models selectable from the UI. Restricted server-side so requests can't spend the key on arbitrary models.
ALLOWED_MODELS = [
    "openrouter/openai/gpt-4o-mini",
    "openrouter/openai/gpt-4.1-mini",
    "openrouter/openai/gpt-4o",
    "openrouter/anthropic/claude-haiku-4.5",
    "openrouter/anthropic/claude-sonnet-4.5",
    "openrouter/google/gemini-3.5-flash",
    "openrouter/deepseek/deepseek-chat",
]


def make_lm(model: str, temperature: float = 0.3) -> dspy.LM:
    key = os.getenv("DSPY_API_KEY") or (os.getenv("OPENROUTER_API_KEY") if model.startswith("openrouter/") else None)
    kwargs = {"api_key": key} if key else {}
    if os.getenv("DSPY_API_BASE"):
        kwargs["api_base"] = os.environ["DSPY_API_BASE"]
    return dspy.LM(model, temperature=temperature, max_tokens=8000, **kwargs)


def configure_lm() -> bool:
    """Configure DSPy from DSPY_MODEL (e.g. 'openai/gpt-4o-mini'); provider key from env."""
    model = os.getenv("DSPY_MODEL")
    if not model:
        return False
    key = os.getenv("DSPY_API_KEY") or (os.getenv("OPENROUTER_API_KEY") if model.startswith("openrouter/") else None)
    kwargs = {"api_key": key} if key else {}
    if os.getenv("DSPY_API_BASE"):
        kwargs["api_base"] = os.environ["DSPY_API_BASE"]
    dspy.configure(lm=dspy.LM(model, **kwargs))
    return True


def load_orchestrator() -> CourseOrchestrator:
    prog = CourseOrchestrator()
    if COMPILED_PATH.exists():
        prog.load(str(COMPILED_PATH))
    return prog


def generate_plan(text: str, llm_enabled: bool, model: Optional[str] = None,
                  temperature: float = 0.3, max_concepts: int = 12) -> tuple[CourseGraphPlan, str]:
    """Return (plan, source). source is 'dspy' or 'fallback'."""
    if not llm_enabled:
        return fallback_plan(text), "fallback"
    prog = load_orchestrator()
    if model:
        with dspy.context(lm=make_lm(model, temperature)):
            return prog(text=text, max_concepts=max_concepts).plan, "dspy"
    return prog(text=text, max_concepts=max_concepts).plan, "dspy"


def plan_to_json(plan: CourseGraphPlan) -> str:
    return json.dumps(plan.model_dump(), indent=2)
