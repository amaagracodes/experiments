"use client";
import { FPS } from "@/types";

export interface GraphParams {
  planner: "dspy" | "fallback";
  model: string;
  temperature: number;
  max_scenes: number;
  repair_attempts: number;
}
export interface VideoParams {
  frames_per_word: number;
  min_frames: number;
  narration: boolean;
  speech_rate: number;
  // client-only (browser speech)
  voice: string | null;
  pitch: number;
  volume: number;
}
export const DEFAULT_GRAPH_PARAMS: GraphParams = {
  planner: "dspy", model: "openrouter/openai/gpt-4o-mini", temperature: 0.3, max_scenes: 12, repair_attempts: 1,
};
export const DEFAULT_VIDEO_PARAMS: VideoParams = {
  frames_per_word: 12, min_frames: 60, narration: true, speech_rate: 1, voice: null, pitch: 1, volume: 1,
};

const label = "text-xs text-slate-400";
const input = "w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1 text-sm outline-none focus:border-indigo-500 disabled:opacity-50";

function Slider({ name, value, min, max, step = 1, onChange, hint, disabled }: {
  name: string; value: number; min: number; max: number; step?: number; hint?: string; disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex justify-between"><span className={label}>{name}</span><span className="text-xs font-mono">{value}{hint}</span></div>
      <input type="range" className="w-full accent-indigo-500" min={min} max={max} step={step} value={value}
        disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export default function ParamsPanel({ graph, video, models, llm, voices, onGraph, onVideo, disabled }: {
  graph: GraphParams; video: VideoParams; models: string[]; llm: boolean; disabled: boolean;
  voices: SpeechSynthesisVoice[];
  onGraph: (p: GraphParams) => void; onVideo: (p: VideoParams) => void;
}) {
  const dspy = graph.planner === "dspy";
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-3">
      <div className="col-span-2 text-sm font-semibold text-slate-300">Graph (DSPy)</div>
      <label className="block">
        <span className={label}>Planner</span>
        <select className={input} value={graph.planner} disabled={disabled}
          onChange={(e) => onGraph({ ...graph, planner: e.target.value as GraphParams["planner"] })}>
          <option value="dspy" disabled={!llm}>DSPy (LLM){llm ? "" : " – not configured"}</option>
          <option value="fallback">Deterministic Quicksort</option>
        </select>
      </label>
      <label className="block">
        <span className={label}>Model</span>
        <select className={input} value={graph.model} disabled={disabled || !dspy}
          onChange={(e) => onGraph({ ...graph, model: e.target.value })}>
          {models.map((m) => <option key={m} value={m}>{m.replace(/^openrouter\//, "")}</option>)}
        </select>
      </label>
      <Slider name="Temperature" value={graph.temperature} min={0} max={1.5} step={0.1} disabled={disabled || !dspy}
        onChange={(v) => onGraph({ ...graph, temperature: v })} />
      <Slider name="Max scenes" value={graph.max_scenes} min={3} max={24} disabled={disabled || !dspy}
        onChange={(v) => onGraph({ ...graph, max_scenes: v })} />
      <Slider name="Repair attempts" value={graph.repair_attempts} min={0} max={3} disabled={disabled || !dspy}
        onChange={(v) => onGraph({ ...graph, repair_attempts: v })} />
      <div />
      <div className="col-span-2 text-sm font-semibold text-slate-300 pt-1">Video (Remotion, {FPS} FPS)</div>
      <Slider name="Frames per narration word" value={video.frames_per_word} min={4} max={30} disabled={disabled}
        hint={` (${(video.frames_per_word / FPS).toFixed(2)}s)`} onChange={(v) => onVideo({ ...video, frames_per_word: v })} />
      <Slider name="Min frames per scene" value={video.min_frames} min={15} max={300} step={15} disabled={disabled}
        hint={` (${(video.min_frames / FPS).toFixed(1)}s)`} onChange={(v) => onVideo({ ...video, min_frames: v })} />
      <div className="col-span-2 flex items-center justify-between text-sm font-semibold text-slate-300 pt-1">
        <span>Narration (browser speech, SSML)</span>
        <label className="flex items-center gap-2 text-xs font-normal">
          <input type="checkbox" className="accent-indigo-500" checked={video.narration}
            onChange={(e) => onVideo({ ...video, narration: e.target.checked })} />
          enabled
        </label>
      </div>
      <label className="block col-span-2">
        <span className={label}>Voice</span>
        <select className={input} value={video.voice ?? ""} disabled={!video.narration}
          onChange={(e) => onVideo({ ...video, voice: e.target.value || null })}>
          <option value="">Browser default</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang}){v.localService ? "" : " · online"}</option>)}
        </select>
      </label>
      <Slider name="Speech rate" value={video.speech_rate} min={0.5} max={2} step={0.05} disabled={disabled || !video.narration}
        hint="×" onChange={(v) => onVideo({ ...video, speech_rate: v })} />
      <Slider name="Pitch" value={video.pitch} min={0.5} max={1.5} step={0.05} disabled={!video.narration}
        hint="×" onChange={(v) => onVideo({ ...video, pitch: v })} />
      <Slider name="Volume" value={video.volume} min={0} max={1} step={0.05} disabled={!video.narration}
        onChange={(v) => onVideo({ ...video, volume: v })} />
    </div>
  );
}
