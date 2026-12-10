import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import type { SceneNode, SceneState } from "@/types";

const COLORS = { pivot: "#f59e0b", left: "#3b82f6", right: "#a855f7", base: "#334155" };
const AREA_W = 1120;

/** Map each element (by value + occurrence) to its index in `prev`, for smooth transitions. */
function previousIndices(prev: number[] | undefined, cur: number[]): number[] {
  if (!prev) return cur.map((_, i) => i);
  const used = new Set<number>();
  return cur.map((v, i) => {
    const j = prev.findIndex((p, k) => p === v && !used.has(k));
    if (j === -1) return i;
    used.add(j);
    return j;
  });
}

export const ArrayPartition: React.FC<{ scene: SceneNode; prev?: SceneState }> = ({ scene, prev }) => {
  const frame = useCurrentFrame();
  const s = scene.state;
  const n = Math.max(1, s.array.length);
  const box = Math.min(110, AREA_W / n - 10);
  const slot = box + 10;
  const x0 = (1280 - slot * n + 10) / 2;
  const t = interpolate(frame, [0, 30], [0, 1], { easing: Easing.inOut(Easing.cubic), extrapolateRight: "clamp" });
  const enter = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: "clamp" });
  const maxV = Math.max(1, ...s.array.map(Math.abs));
  const prevIdx = previousIndices(prev?.array, s.array);

  const xOf = (i: number) => x0 + i * slot;
  const pointerX = (cur: number | null, before: number | null | undefined) => {
    if (cur == null) return null;
    const from = before ?? cur;
    return xOf(from + (cur - from) * t);
  };

  const marker = (label: string, cur: number | null, before: number | null | undefined, color: string, top: number) => {
    const x = pointerX(cur, before);
    if (x == null) return null;
    return (
      <div style={{ position: "absolute", left: x, top, width: box, textAlign: "center", color, fontSize: 24, fontWeight: 700 }}>
        {label}
        <div style={{ fontSize: 30, lineHeight: "20px" }}>▼</div>
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ background: "#0f172a", color: "white", fontFamily: "system-ui, sans-serif", opacity: enter }}>
      <div style={{ position: "absolute", top: 40, width: "100%", textAlign: "center", fontSize: 52, fontWeight: 700 }}>{scene.title}</div>
      {marker("pivot", s.pivot_index, prev?.pivot_index, COLORS.pivot, 190)}
      {marker("left", s.left_pointer, prev?.left_pointer, COLORS.left, 250)}
      {marker("right", s.right_pointer, prev?.right_pointer, COLORS.right, 310)}
      {s.array.map((v, i) => {
        const x = xOf(prevIdx[i] + (i - prevIdx[i]) * t);
        const color = i === s.pivot_index ? COLORS.pivot : i === s.left_pointer ? COLORS.left : i === s.right_pointer ? COLORS.right : COLORS.base;
        const h = 60 + (Math.abs(v) / maxV) * 220;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: 380 + (280 - h), width: box, height: h, background: color, borderRadius: 12, display: "flex", alignItems: "flex-start", justifyContent: "center", paddingTop: 10, fontSize: Math.min(40, box * 0.45), fontWeight: 700 }}>
            {v}
            <div style={{ position: "absolute", bottom: -34, fontSize: 20, color: "#94a3b8", fontWeight: 400 }}>{i}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", bottom: 20, width: "100%", textAlign: "center", fontSize: 32, color: "#e2e8f0" }}>{s.caption}</div>
    </AbsoluteFill>
  );
};
