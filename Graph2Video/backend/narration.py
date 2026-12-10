"""Expressive SSML for browser narration.

Browsers don't interpret SSML, so the frontend has a small interpreter for the subset produced
here: <speak>, <prosody rate pitch volume>, <emphasis level>, <break time>. Variation rules
(to avoid a monotone read):
  * each component type has its own baseline (title = warmer/slower, code = deliberate);
  * every scene shifts its baseline pitch/rate slightly so consecutive scenes differ;
  * within a scene, sentences follow a contour: opener a bit higher, closer lower and slower,
    questions rise, exclamations lift;
  * key terms, numbers that are in the pivot/pointer state, and title words get <emphasis>;
  * pauses after commas, between sentences, and before transition words.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from xml.sax.saxutils import escape

FPS = 30
BASE_WPM = 165  # typical browser voice at rate 1.0

TYPE_STYLE = {  # (rate multiplier, pitch % offset)
    "TitleCard": (0.92, 6),
    "ConceptCard": (1.0, 0),
    "Definition": (0.94, 2),
    "Comparison": (1.02, 1),
    "ProcessFlow": (0.98, 0),
    "KeyStats": (0.95, 4),
    "QuizCheck": (0.96, 7),
    "Recap": (0.93, -2),
    "ArrayPartition": (1.0, 0),
    "CodeStep": (0.9, -3),
}
SCENE_PITCH_CYCLE = [0, 4, -3, 2, -2, 5, -4]
SCENE_RATE_CYCLE = [1.0, 1.04, 0.97, 1.02, 0.98]
KEY_TERMS = {
    "pivot", "partition", "partitioning", "smaller", "larger", "less", "greater", "sorted", "final",
    "recursively", "recursive", "recurse", "swap", "swaps", "left", "right", "first", "finally",
    "every", "never", "always", "base", "case", "divide", "conquer", "merge", "minimum", "maximum",
}
TRANSITIONS = {"now", "then", "next", "finally", "so", "but", "however", "first", "after"}
SENTENCE_RE = re.compile(r"[^.!?]+[.!?]*")
WORD_RE = re.compile(r"(\s+|[,;:])")


@dataclass
class Segment:
    text: str
    rate: float  # multiplier
    pause_ms: int  # pause after this segment


def _pct(p: int) -> str:
    return f"{p:+d}%"


def _emphasize(sentence: str, hot_numbers: set[str], title_words: set[str]) -> str:
    out = []
    for tok in WORD_RE.split(sentence):
        if not tok or tok.isspace():
            out.append(tok or "")
            continue
        if tok in ",;:":
            out.append(tok + '<break time="160ms"/>')
            continue
        core = re.sub(r"[^\w-]", "", tok).lower()
        safe = escape(tok)
        if core in hot_numbers:
            out.append(f'<emphasis level="strong">{safe}</emphasis>')
        elif core in KEY_TERMS or (len(core) > 4 and core in title_words):
            out.append(f'<emphasis level="moderate">{safe}</emphasis>')
        else:
            out.append(safe)
    return "".join(out)


def build_ssml(node, index: int) -> tuple[str, list[Segment]]:
    """Return (ssml, segments). Segments are used for duration estimates."""
    base_rate, base_pitch = TYPE_STYLE.get(node.component_type, (1.0, 0))
    base_rate *= SCENE_RATE_CYCLE[index % len(SCENE_RATE_CYCLE)]
    base_pitch += SCENE_PITCH_CYCLE[index % len(SCENE_PITCH_CYCLE)]

    s = node.state
    hot = set()
    for i in (s.pivot_index, s.left_pointer, s.right_pointer):
        if i is not None and 0 <= i < len(s.array):
            hot.add(str(s.array[i]))
    for st in s.stats:  # headline numbers get strong emphasis
        hot.update(re.sub(r"[^\w-]", "", t).lower() for t in st.value.split())
    if s.term:
        hot.update(w.lower() for w in re.findall(r"\w+", s.term) if len(w) > 3)
    title_words = {w.lower() for w in re.findall(r"\w+", node.title)}

    sentences = [x.strip() for x in SENTENCE_RE.findall(node.narration) if x.strip()] or [node.narration]
    parts, segments = [], []
    n = len(sentences)
    for i, sent in enumerate(sentences):
        rate, pitch, volume = base_rate, base_pitch, "medium"
        if i == 0 and n > 1:
            pitch += 4
        if i == n - 1 and n > 1:
            pitch -= 4
            rate *= 0.95
        if sent.endswith("?"):
            pitch += 8
        elif sent.endswith("!"):
            pitch += 6
            volume = "loud"
        first = re.sub(r"\W", "", sent.split()[0]).lower() if sent.split() else ""
        lead = '<break time="250ms"/>' if i > 0 and first in TRANSITIONS else ""
        pause = 450 if i < n - 1 else 200
        body = _emphasize(sent, hot, title_words)
        parts.append(f'{lead}<prosody rate="{rate:.2f}" pitch="{_pct(pitch)}" volume="{volume}">{body}</prosody>'
                     f'<break time="{pause}ms"/>')
        segments.append(Segment(sent, rate, pause + (250 if lead else 0) + 160 * sent.count(",")))
    ssml = '<speak><break time="200ms"/>' + "".join(parts) + "</speak>"
    return ssml, segments


def speech_frames(segments: list[Segment], speech_rate: float = 1.0) -> int:
    """Estimated frames needed to speak the segments at the given base speech rate."""
    seconds = 0.2
    for seg in segments:
        words = len(seg.text.split())
        seconds += words * 60 / (BASE_WPM * seg.rate * speech_rate) + seg.pause_ms / 1000
    return int(seconds * FPS + 0.5)
