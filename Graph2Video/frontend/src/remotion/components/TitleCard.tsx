import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import type { SceneNode } from "@/types";

export const TitleCard: React.FC<{ scene: SceneNode; topic: string }> = ({ scene, topic }) => {
  const frame = useCurrentFrame();
  const fade = (start: number) => interpolate(frame, [start, start + 20], [0, 1], { extrapolateRight: "clamp" });
  const rise = (start: number) => interpolate(frame, [start, start + 20], [24, 0], { extrapolateRight: "clamp" });
  const sub = scene.state.subtitle || scene.state.caption || scene.narration;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(135deg,#0f172a,#1e1b4b)", justifyContent: "center", alignItems: "center", color: "white", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ opacity: fade(0), transform: `translateY(${rise(0)}px)`, padding: "8px 22px", borderRadius: 999, background: "#4f46e5", fontSize: 28, marginBottom: 32 }}>
        {topic}
      </div>
      <div style={{ opacity: fade(10), transform: `translateY(${rise(10)}px)`, fontSize: 84, fontWeight: 800, textAlign: "center", maxWidth: 1100 }}>
        {scene.title}
      </div>
      <div style={{ opacity: fade(30), transform: `translateY(${rise(30)}px)`, fontSize: 36, color: "#cbd5e1", marginTop: 28, maxWidth: 1000, textAlign: "center" }}>
        {sub}
      </div>
    </AbsoluteFill>
  );
};
