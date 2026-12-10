import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { ReactNode } from "react";

export const ACCENTS = ["#6366f1", "#f59e0b", "#10b981", "#ec4899", "#06b6d4", "#a855f7"];

/** Fade/slide-in helper: 0 -> 1 between `start` and `start + len` frames. */
export function useReveal(start: number, len = 15) {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, start + len], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return { opacity: t, transform: `translateY(${(1 - t) * 20}px)` };
}

/** Even spacing of N reveals across the first ~60% of the scene. */
export function stagger(i: number, n: number, duration: number, first = 15) {
  const span = Math.max(20, duration * 0.6 - first);
  return first + (n <= 1 ? 0 : (i * span) / (n - 1));
}

export const Frame: React.FC<{ kicker: string; title: string; caption?: string; accent?: string; children: ReactNode }> = ({
  kicker, title, caption, accent = "#6366f1", children,
}) => {
  const head = useReveal(0, 12);
  const cap = useReveal(25, 15);
  return (
    <AbsoluteFill style={{ background: "#0f172a", color: "white", fontFamily: "system-ui, sans-serif", padding: "48px 80px" }}>
      <div style={head}>
        <div style={{ color: accent, fontSize: 22, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{kicker}</div>
        <div style={{ fontSize: 54, fontWeight: 800, marginTop: 6 }}>{title}</div>
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>{children}</div>
      {caption ? <div style={{ ...cap, fontSize: 28, color: "#cbd5e1", textAlign: "center" }}>{caption}</div> : null}
    </AbsoluteFill>
  );
};
