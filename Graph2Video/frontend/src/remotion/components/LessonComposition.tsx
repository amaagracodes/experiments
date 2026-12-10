import { AbsoluteFill, Series } from "remotion";
import type { ComponentType, SceneNode } from "@/types";
import { TitleCard } from "./TitleCard";
import { ArrayPartition } from "./ArrayPartition";
import { CodeStep } from "./CodeStep";
import { Comparison, ConceptCard, Definition, KeyStats, ProcessFlow, QuizCheck, Recap } from "./Generic";

export interface LessonProps {
  topic: string;
  scenes: SceneNode[];
}

/** If a scene lacks the data its component needs, fall back to a ConceptCard built from what it has. */
function resolve(scene: SceneNode): { type: ComponentType; scene: SceneNode } {
  const s = scene.state;
  const ok: Record<ComponentType, boolean> = {
    TitleCard: true,
    ConceptCard: s.bullets.length > 0,
    Recap: s.bullets.length > 0,
    Definition: !!(s.term && s.definition),
    Comparison: s.columns.length >= 2,
    ProcessFlow: s.steps.length >= 2,
    KeyStats: s.stats.length > 0,
    QuizCheck: !!s.question && s.options.length >= 2,
    ArrayPartition: s.array.length > 0,
    CodeStep: !!s.code,
  };
  if (ok[scene.component_type]) return { type: scene.component_type, scene };
  const bullets = s.bullets.length ? s.bullets : [s.caption || scene.narration].filter(Boolean);
  return { type: "ConceptCard", scene: { ...scene, state: { ...s, bullets } } };
}

export const LessonComposition: React.FC<LessonProps> = ({ topic, scenes }) => (
  <AbsoluteFill style={{ background: "#0f172a" }}>
    <Series>
      {scenes.map((raw, i) => {
        const { type, scene } = resolve(raw);
        const prevArray = scenes.slice(0, i).reverse().find((p) => p.component_type === "ArrayPartition")?.state;
        return (
          <Series.Sequence key={scene.node_id} durationInFrames={Math.max(1, scene.duration_in_frames)}>
            {type === "TitleCard" ? <TitleCard scene={scene} topic={topic} />
              : type === "CodeStep" ? <CodeStep scene={scene} />
              : type === "ArrayPartition" ? <ArrayPartition scene={scene} prev={prevArray} />
              : type === "Definition" ? <Definition scene={scene} />
              : type === "Comparison" ? <Comparison scene={scene} />
              : type === "ProcessFlow" ? <ProcessFlow scene={scene} />
              : type === "KeyStats" ? <KeyStats scene={scene} />
              : type === "QuizCheck" ? <QuizCheck scene={scene} />
              : type === "Recap" ? <Recap scene={scene} />
              : <ConceptCard scene={scene} />}
          </Series.Sequence>
        );
      })}
    </Series>
  </AbsoluteFill>
);
