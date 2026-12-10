import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { SceneNode } from "@/types";

export const DEFAULT_CODE = `def quicksort(a, lo, hi):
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
    return i`;

const KEYWORDS = new Set(["def", "if", "else", "elif", "for", "in", "return", "while", "range", "and", "or", "not", "function", "const", "let", "var"]);
const TOKEN = /(#.*$|\/\/.*$)|(\b\d+\b)|([A-Za-z_]\w*)|(\s+|.)/g;

function highlight(line: string) {
  const out: React.ReactNode[] = [];
  let m: RegExpExecArray | null;
  let k = 0;
  TOKEN.lastIndex = 0;
  while ((m = TOKEN.exec(line)) !== null) {
    const [tok, comment, num, word] = m;
    const color = comment ? "#64748b" : num ? "#fb923c" : word && KEYWORDS.has(word) ? "#c084fc" : word && line.slice(m.index + tok.length).startsWith("(") ? "#60a5fa" : "#e2e8f0";
    out.push(<span key={k++} style={{ color, whiteSpace: "pre" }}>{tok}</span>);
  }
  return out;
}

export const CodeStep: React.FC<{ scene: SceneNode }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const lines = (scene.state.code || DEFAULT_CODE).split("\n");
  const active = scene.state.code_line;
  const enter = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" });
  const pulse = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: "clamp" });
  const lineH = Math.min(36, 520 / lines.length);
  return (
    <AbsoluteFill style={{ background: "#0f172a", color: "white", fontFamily: "system-ui, sans-serif", opacity: enter }}>
      <div style={{ position: "absolute", top: 36, left: 70, fontSize: 48, fontWeight: 700 }}>{scene.title}</div>
      <div style={{ position: "absolute", top: 120, left: 70, right: 70, background: "#111827", borderRadius: 16, padding: "16px 0", fontFamily: "ui-monospace, Menlo, monospace", fontSize: lineH * 0.65 }}>
        {lines.map((l, i) => {
          const isActive = i + 1 === active;
          return (
            <div key={i} style={{ height: lineH, lineHeight: `${lineH}px`, display: "flex", background: isActive ? `rgba(245,158,11,${0.22 * pulse})` : "transparent", borderLeft: `6px solid ${isActive ? "#f59e0b" : "transparent"}` }}>
              <span style={{ width: 60, textAlign: "right", paddingRight: 20, color: isActive ? "#f59e0b" : "#475569" }}>{i + 1}</span>
              {highlight(l)}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", bottom: 24, width: "100%", textAlign: "center", fontSize: 32, color: "#e2e8f0" }}>{scene.state.caption}</div>
    </AbsoluteFill>
  );
};
