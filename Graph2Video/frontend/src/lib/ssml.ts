/**
 * Minimal SSML interpreter for the Web Speech API.
 * Browsers don't apply SSML markup, so we parse the subset the backend emits and turn it
 * into a list of utterance segments with their own rate/pitch/volume and pauses.
 * Supported: <speak>, <prosody rate pitch volume>, <emphasis level>, <break time|strength>.
 */
export interface SpeechSegment {
  text: string;
  rate: number; // multiplier
  pitch: number; // multiplier, 1 = default
  volume: number; // 0..1
  pauseAfterMs: number;
}

interface Style { rate: number; pitch: number; volume: number }

const VOLUME: Record<string, number> = { silent: 0, "x-soft": 0.4, soft: 0.6, medium: 0.85, loud: 1, "x-loud": 1 };
const RATE: Record<string, number> = { "x-slow": 0.6, slow: 0.8, medium: 1, fast: 1.2, "x-fast": 1.4 };
const PITCH: Record<string, number> = { "x-low": 0.7, low: 0.85, medium: 1, high: 1.15, "x-high": 1.3 };
const STRENGTH: Record<string, number> = { none: 0, "x-weak": 100, weak: 200, medium: 400, strong: 700, "x-strong": 1000 };

function parseRate(v: string | null, base: number) {
  if (!v) return base;
  if (v in RATE) return base * RATE[v];
  if (v.endsWith("%")) return base * (1 + parseFloat(v) / 100) ;
  const n = parseFloat(v);
  return Number.isFinite(n) ? base * n : base;
}
function parsePitch(v: string | null, base: number) {
  if (!v) return base;
  if (v in PITCH) return base * PITCH[v];
  // "+6%" -> relative change; Web Speech pitch is 0..2, so amplify a bit for an audible contour.
  if (v.endsWith("%")) return base * (1 + (parseFloat(v) / 100) * 2);
  return base;
}
function parseTime(v: string | null) {
  if (!v) return 0;
  const n = parseFloat(v);
  return v.endsWith("ms") ? n : v.endsWith("s") ? n * 1000 : n;
}

export function parseSsml(ssml: string): SpeechSegment[] {
  const doc = new DOMParser().parseFromString(ssml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) {
    return [{ text: ssml.replace(/<[^>]+>/g, " "), rate: 1, pitch: 1, volume: 1, pauseAfterMs: 0 }];
  }
  const segs: SpeechSegment[] = [];
  let buf = "";
  let cur: Style = { rate: 1, pitch: 1, volume: 1 };

  const flush = (pause = 0) => {
    const text = buf.replace(/\s+/g, " ").trim();
    if (/\w/.test(text)) segs.push({ text, ...cur, pauseAfterMs: pause });  // skip punctuation-only bits
    else if (pause && segs.length) segs[segs.length - 1].pauseAfterMs += pause;
    buf = "";
  };

  const walk = (node: Node, style: Style) => {
    if (node.nodeType === Node.TEXT_NODE) {
      // A style change starts a new utterance, so each segment keeps one voice setting.
      if (buf && (style.rate !== cur.rate || style.pitch !== cur.pitch || style.volume !== cur.volume)) flush();
      cur = style;
      buf += node.textContent ?? "";
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const tag = el.localName;
    let next = style;
    if (tag === "break") {
      flush(parseTime(el.getAttribute("time")) || STRENGTH[el.getAttribute("strength") ?? "medium"] || 400);
      return;
    }
    if (tag === "prosody") {
      next = {
        rate: parseRate(el.getAttribute("rate"), style.rate),
        pitch: parsePitch(el.getAttribute("pitch"), style.pitch),
        volume: VOLUME[el.getAttribute("volume") ?? ""] ?? style.volume,
      };
    } else if (tag === "emphasis") {
      // Web Speech can't vary voice inside one utterance, and every utterance boundary adds a gap.
      // So only strong emphasis becomes its own segment; moderate emphasis stays inline.
      if (el.getAttribute("level") === "strong") {
        next = { rate: style.rate * 0.85, pitch: style.pitch * 1.18, volume: Math.min(1, style.volume + 0.15) };
      }
    } else if (tag === "p" || tag === "s") {
      flush();
    }
    el.childNodes.forEach((c) => walk(c, next));
    if (tag === "p" || tag === "s") flush(tag === "p" ? 500 : 250);
  };
  walk(doc.documentElement, cur);
  flush();
  return segs;
}
