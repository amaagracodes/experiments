// Mirrors backend/orchestrator.py. Keep in sync.
export type ComponentType =
  | "TitleCard" | "ConceptCard" | "Definition" | "Comparison" | "ProcessFlow"
  | "KeyStats" | "QuizCheck" | "Recap" | "ArrayPartition" | "CodeStep";

export interface Column { title: string; points: string[] }
export interface Stat { value: string; label: string }

/** Props for every component; each component reads only its own fields. */
export interface SceneState {
  caption: string;
  subtitle?: string | null;
  bullets: string[];
  term?: string | null;
  definition?: string | null;
  example?: string | null;
  columns: Column[];
  steps: string[];
  active_step?: number | null;
  stats: Stat[];
  question?: string | null;
  options: string[];
  answer_index?: number | null;
  array: number[];
  pivot_index: number | null;
  left_pointer: number | null;
  right_pointer: number | null;
  code?: string | null;
  code_line: number;
}

export interface SceneNode {
  node_id: string;
  title: string;
  prerequisite_ids: string[];
  component_type: ComponentType;
  duration_in_frames: number;
  narration: string;
  state: SceneState;
  ssml?: string | null;
}

export interface GraphEdge {
  source: string;
  target: string;
  relation: string;
}

export interface GraphPayload {
  course_topic: string;
  learning_objectives?: string[];
  nodes: SceneNode[];
  edges: GraphEdge[];
}

export type StreamEvent =
  | { type: "status"; stage: string; source?: string }
  | { type: "warning"; issues: string[] }
  | { type: "graph"; data: GraphPayload }
  | { type: "scene"; data: SceneNode }
  | { type: "done" }
  | { type: "error"; message: string };

export const FPS = 30;
export const WIDTH = 1280;
export const HEIGHT = 720;
