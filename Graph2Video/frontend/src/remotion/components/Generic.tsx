import { interpolate, useCurrentFrame } from "remotion";
import type { SceneNode } from "@/types";
import { ACCENTS, Frame, stagger, useReveal } from "./Frame";

type P = { scene: SceneNode };

const Bullet: React.FC<{ text: string; start: number; color: string; icon?: string }> = ({ text, start, color, icon = "●" }) => {
  const r = useReveal(start);
  return (
    <div style={{ ...r, display: "flex", gap: 22, alignItems: "baseline", fontSize: 40, margin: "14px 0" }}>
      <span style={{ color, fontSize: icon === "●" ? 26 : 38 }}>{icon}</span>
      <span>{text}</span>
    </div>
  );
};

export const ConceptCard: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const ex = useReveal(stagger(s.bullets.length, s.bullets.length + 1, scene.duration_in_frames));
  return (
    <Frame kicker="Concept" title={scene.title} caption={s.caption}>
      {s.bullets.map((b, i) => <Bullet key={i} text={b} color={ACCENTS[i % ACCENTS.length]}
        start={stagger(i, s.bullets.length + (s.example ? 1 : 0), scene.duration_in_frames)} />)}
      {s.example ? (
        <div style={{ ...ex, marginTop: 22, padding: "18px 26px", borderLeft: "6px solid #f59e0b", background: "#1e293b", borderRadius: 12, fontSize: 30, color: "#e2e8f0" }}>
          <b style={{ color: "#f59e0b" }}>Example: </b>{s.example}
        </div>
      ) : null}
    </Frame>
  );
};

export const Recap: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  return (
    <Frame kicker="Recap" title={scene.title} caption={s.caption} accent="#10b981">
      {s.bullets.map((b, i) => <Bullet key={i} text={b} icon="✓" color="#10b981"
        start={stagger(i, s.bullets.length, scene.duration_in_frames)} />)}
    </Frame>
  );
};

export const Definition: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const term = useReveal(8);
  const def = useReveal(25);
  const ex = useReveal(Math.min(70, scene.duration_in_frames * 0.4));
  return (
    <Frame kicker="Definition" title={scene.title} caption={s.caption} accent="#06b6d4">
      <div style={{ ...term, fontSize: 72, fontWeight: 800, color: "#67e8f9" }}>{s.term}</div>
      <div style={{ ...def, fontSize: 40, marginTop: 18, lineHeight: 1.35, maxWidth: 1050 }}>{s.definition}</div>
      {s.example ? <div style={{ ...ex, fontSize: 30, marginTop: 26, color: "#cbd5e1" }}><b style={{ color: "#f59e0b" }}>e.g. </b>{s.example}</div> : null}
    </Frame>
  );
};

export const Comparison: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const cols = s.columns.slice(0, 3);
  const frame = useCurrentFrame();
  return (
    <Frame kicker="Compare" title={scene.title} caption={s.caption} accent="#ec4899">
      <div style={{ display: "flex", gap: 28 }}>
        {cols.map((c, i) => {
          const start = stagger(i, cols.length, scene.duration_in_frames, 10);
          const t = interpolate(frame, [start, start + 15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const color = ACCENTS[i % ACCENTS.length];
          return (
            <div key={i} style={{ flex: 1, opacity: t, transform: `scale(${0.92 + 0.08 * t})`, background: "#1e293b", borderRadius: 18, borderTop: `8px solid ${color}`, padding: "22px 26px" }}>
              <div style={{ fontSize: 36, fontWeight: 800, color }}>{c.title}</div>
              {c.points.map((p, j) => <div key={j} style={{ fontSize: 28, marginTop: 12, color: "#e2e8f0" }}>• {p}</div>)}
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

export const ProcessFlow: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const frame = useCurrentFrame();
  const steps = s.steps.slice(0, 6);
  const active = s.active_step ?? -1;
  return (
    <Frame kicker="Process" title={scene.title} caption={s.caption} accent="#f59e0b">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
        {steps.map((st, i) => {
          const start = stagger(i, steps.length, scene.duration_in_frames * 0.7, 8);
          const t = interpolate(frame, [start, start + 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const on = i === active;
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, opacity: t }}>
              <div style={{ width: Math.min(200, 1050 / steps.length - 40), minHeight: 150, borderRadius: 16, padding: 16, textAlign: "center",
                background: on ? "#78350f" : "#1e293b", border: `3px solid ${on ? "#f59e0b" : "#334155"}`, boxShadow: on ? "0 0 30px #f59e0b88" : "none",
                display: "flex", flexDirection: "column", justifyContent: "center", gap: 8 }}>
                <div style={{ fontSize: 26, fontWeight: 800, color: on ? "#fbbf24" : "#94a3b8" }}>{i + 1}</div>
                <div style={{ fontSize: 24, fontWeight: 600 }}>{st}</div>
              </div>
              {i < steps.length - 1 ? <div style={{ fontSize: 34, color: "#64748b" }}>→</div> : null}
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

export const KeyStats: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const frame = useCurrentFrame();
  const stats = s.stats.slice(0, 3);
  return (
    <Frame kicker="By the numbers" title={scene.title} caption={s.caption} accent="#10b981">
      <div style={{ display: "flex", justifyContent: "center", gap: 40 }}>
        {stats.map((st, i) => {
          const start = stagger(i, stats.length, scene.duration_in_frames, 10);
          const t = interpolate(frame, [start, start + 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          // count up the leading number when the value starts with one
          const m = st.value.match(/^([^\d-]*)(-?\d+(?:\.\d+)?)(.*)$/);
          const shown = m ? `${m[1]}${(parseFloat(m[2]) * t).toFixed(m[2].includes(".") ? m[2].split(".")[1].length : 0)}${m[3]}` : st.value;
          return (
            <div key={i} style={{ opacity: t, flex: 1, maxWidth: 360, textAlign: "center", background: "#1e293b", borderRadius: 20, padding: "30px 20px" }}>
              <div style={{ fontSize: 88, fontWeight: 900, color: ACCENTS[(i + 2) % ACCENTS.length] }}>{shown}</div>
              <div style={{ fontSize: 28, color: "#cbd5e1", marginTop: 8 }}>{st.label}</div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
};

export const QuizCheck: React.FC<P> = ({ scene }) => {
  const s = scene.state;
  const frame = useCurrentFrame();
  const revealAt = Math.round(scene.duration_in_frames * 0.7);
  const shown = frame >= revealAt;
  const q = useReveal(5);
  return (
    <Frame kicker="Quick check" title={scene.title} accent="#a855f7"
      caption={shown ? s.caption : `Answer in ${Math.max(0, Math.ceil((revealAt - frame) / 30))}s…`}>
      <div style={{ ...q, fontSize: 40, fontWeight: 700, marginBottom: 22 }}>{s.question}</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
        {s.options.slice(0, 4).map((o, i) => {
          const right = shown && i === s.answer_index;
          const wrong = shown && i !== s.answer_index;
          return (
            <div key={i} style={{ padding: "18px 24px", borderRadius: 14, fontSize: 30, background: right ? "#065f46" : "#1e293b",
              border: `3px solid ${right ? "#10b981" : "#334155"}`, opacity: wrong ? 0.45 : 1 }}>
              <b style={{ color: "#a78bfa", marginRight: 12 }}>{"ABCD"[i]}</b>{o}{right ? "  ✓" : ""}
            </div>
          );
        })}
      </div>
    </Frame>
  );
};
