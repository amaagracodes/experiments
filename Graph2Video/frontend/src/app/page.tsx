"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { Clapperboard, Loader2, Network } from "lucide-react";
import GraphPanel from "@/components/GraphPanel";
import ParamsPanel, { DEFAULT_GRAPH_PARAMS, DEFAULT_VIDEO_PARAMS, type GraphParams, type VideoParams } from "@/components/ParamsPanel";
import { LessonComposition } from "@/remotion/components/LessonComposition";
import { streamNdjson } from "@/lib/ndjson";
import { Narrator } from "@/lib/narrator";
import { FPS, HEIGHT, WIDTH, type GraphPayload, type SceneNode, type StreamEvent } from "@/types";

const API = process.env.NEXT_PUBLIC_API_URL ?? "";
const STAGES = ["Extracting Graph", "Validating Order", "Graph Ready", "Streaming Scenes", "Ready"];

const DEFAULT_TEXT = `Marketing a new granola brand. Start by defining the target audience: busy, health-conscious professionals aged 25-40 who skip breakfast. Position the product as a high-protein, low-sugar breakfast you can eat in five minutes.
Choose channels by funnel stage: Instagram and TikTok build awareness, partnerships with gyms and cafes drive trial, and email keeps customers coming back.
Launch with a sampling campaign, then measure two numbers: conversion from sample to first purchase, and the repeat purchase rate after 60 days. Iterate on messaging based on what the data shows.`

const cell = "min-h-0 min-w-0 flex flex-col border-slate-700";
const header = "flex items-center justify-between gap-2 px-4 py-2 border-b border-slate-700 text-sm font-semibold text-slate-300";
const btn = "flex items-center gap-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-3 py-1.5 text-sm font-semibold text-white";

export default function Home() {
  const [text, setText] = useState(DEFAULT_TEXT);
  const [graphParams, setGraphParams] = useState<GraphParams>(DEFAULT_GRAPH_PARAMS);
  const [videoParams, setVideoParams] = useState<VideoParams>(DEFAULT_VIDEO_PARAMS);
  const [models, setModels] = useState<string[]>([DEFAULT_GRAPH_PARAMS.model]);
  const [llm, setLlm] = useState(true);
  const [graph, setGraph] = useState<GraphPayload | null>(null);
  const [scenes, setScenes] = useState<SceneNode[]>([]);
  const [stage, setStage] = useState("Idle");
  const [busy, setBusy] = useState<null | "graph" | "video">(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [runId, setRunId] = useState(0);
  const playerRef = useRef<PlayerRef>(null);
  const narratorRef = useRef<Narrator | null>(null);
  const spokenRef = useRef(-1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const videoParamsRef = useRef(videoParams);
  videoParamsRef.current = videoParams;
  const scenesRef = useRef(scenes);
  scenesRef.current = scenes;
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch(`${API}/api/options`).then((r) => r.json()).then((o) => {
      setModels(o.models);
      setLlm(o.llm);
      setGraphParams((p) => ({ ...p, model: o.default_model, planner: o.llm ? p.planner : "fallback" }));
    }).catch(() => {});
  }, []);

  const starts = useMemo(() => {
    let acc = 0;
    return scenes.map((s) => {
      const start = acc;
      acc += Math.max(1, s.duration_in_frames);
      return { id: s.node_id, start, end: acc };
    });
  }, [scenes]);
  const total = starts.length ? starts[starts.length - 1].end : 1;

  // Browser voices load asynchronously.
  useEffect(() => {
    narratorRef.current = new Narrator();
    if (!narratorRef.current.supported) return;
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => { speechSynthesis.removeEventListener("voiceschanged", load); narratorRef.current?.stop(); };
  }, []);

  const speakScene = useCallback((idx: number) => {
    const n = narratorRef.current;
    const sc = scenesRef.current[idx];
    const vp = videoParamsRef.current;
    spokenRef.current = idx;
    if (!n || !sc || !vp.narration) return;
    n.speak(sc.ssml || sc.narration, { voiceURI: vp.voice, rate: vp.speech_rate, pitch: vp.pitch, volume: vp.volume });
  }, []);

  // Sync graph highlight and narration to the player's current frame.
  const hasScenes = scenes.length > 0;
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const indexAt = (frame: number) => starts.findIndex((s) => frame >= s.start && frame < s.end);
    const onFrame = (e: { detail: { frame: number } }) => {
      const idx = indexAt(e.detail.frame);
      if (idx < 0) return;
      setActiveId((cur) => (cur === starts[idx].id ? cur : starts[idx].id));
      if (idx !== spokenRef.current && p.isPlaying()) speakScene(idx);
    };
    const onPlay = () => speakScene(Math.max(0, indexAt(p.getCurrentFrame())));
    const onStop = () => { narratorRef.current?.stop(); spokenRef.current = -1; };
    const onSeeked = () => { onStop(); if (p.isPlaying()) onPlay(); };
    p.addEventListener("frameupdate", onFrame);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onStop);
    p.addEventListener("ended", onStop);
    p.addEventListener("seeked", onSeeked);
    return () => {
      p.removeEventListener("frameupdate", onFrame);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onStop);
      p.removeEventListener("ended", onStop);
      p.removeEventListener("seeked", onSeeked);
    };
  }, [starts, hasScenes, runId, speakScene]);

  // Turning narration off mid-playback silences it immediately.
  useEffect(() => { if (!videoParams.narration) narratorRef.current?.stop(); }, [videoParams.narration]);

  const onEvent = useCallback((ev: StreamEvent) => {
    switch (ev.type) {
      case "status": setStage(ev.stage); break;
      case "warning": setWarnings((w) => [...w, ...ev.issues]); break;
      case "graph": setGraph(ev.data); break;
      case "scene": setScenes((prev) => [...prev, ev.data]); break;
      case "error": setError(ev.message); setStage("Error"); break;
    }
  }, []);

  const run = async (kind: "graph" | "video", url: string, body: unknown) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    narratorRef.current?.stop(); spokenRef.current = -1;
    setBusy(kind); setError(null); setScenes([]); setActiveId(null); setRunId((r) => r + 1);
    if (kind === "graph") { setGraph(null); setWarnings([]); }
    try {
      await streamNdjson(url, body, onEvent, ctrl.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") { setError((e as Error).message); setStage("Error"); }
    } finally {
      setBusy(null);
    }
  };

  const generateGraph = () => run("graph", `${API}/api/graph-stream`, { text, params: graphParams, video: videoParams });
  const generateVideo = () => graph && run("video", `${API}/api/video-stream`, { graph, video: videoParams });
  const stageIdx = STAGES.indexOf(stage);
  const activeScene = scenes.find((s) => s.node_id === activeId);

  return (
    <main className="h-screen grid grid-cols-[35%_65%] grid-rows-2">
      {/* Top-left: input text */}
      <section className={`${cell} border-r border-b`}>
        <div className={header}>
          <span>Graph2Video · Lesson text</span>
          <button className={btn} onClick={generateGraph} disabled={!!busy || !text.trim()}>
            {busy === "graph" ? <Loader2 className="animate-spin" size={16} /> : <Network size={16} />}
            Generate Graph
          </button>
        </div>
        <textarea
          className="flex-1 m-3 rounded-lg bg-slate-900 border border-slate-700 p-3 text-sm resize-none outline-none focus:border-indigo-500"
          value={text} onChange={(e) => setText(e.target.value)}
        />
      </section>

      {/* Top-right: DSPy graph */}
      <section className={`${cell} border-b`}>
        <div className={header}>
          <span>Pedagogical graph{graph ? ` · ${graph.course_topic} · ${graph.nodes.length} nodes` : ""}</span>
          <button className={btn} onClick={generateVideo} disabled={!!busy || !graph}>
            {busy === "video" ? <Loader2 className="animate-spin" size={16} /> : <Clapperboard size={16} />}
            Generate Video
          </button>
        </div>
        {graph?.learning_objectives?.length ? (
          <div className="px-4 py-1.5 border-b border-slate-800 text-xs text-slate-400 truncate" title={graph.learning_objectives.join("\n")}>
            Objectives: {graph.learning_objectives.join(" · ")}
          </div>
        ) : null}
        <div className="flex-1 min-h-0">
          {busy === "graph" && !graph
            ? <div className="h-full flex items-center justify-center gap-2 text-slate-400"><Loader2 className="animate-spin" size={18} /> DSPy is extracting the graph…</div>
            : <GraphPanel graph={graph} activeId={activeId} />}
        </div>
      </section>

      {/* Bottom-left: parameters + status */}
      <section className={`${cell} border-r overflow-y-auto`}>
        <div className={header}><span>Parameters</span></div>
        <div className="p-4 flex flex-col gap-4">
          <ParamsPanel graph={graphParams} video={videoParams} models={models} llm={llm} voices={voices} disabled={!!busy}
            onGraph={setGraphParams} onVideo={setVideoParams} />
          <div className="rounded-lg bg-slate-900 border border-slate-700 p-3 text-sm">
            <div className="flex flex-wrap gap-x-2 gap-y-1">
              {STAGES.map((s, i) => (
                <span key={s} className={i === stageIdx ? "text-amber-400 font-semibold" : i < stageIdx ? "text-emerald-400" : "text-slate-500"}>
                  {s}{i < STAGES.length - 1 ? " →" : ""}
                </span>
              ))}
            </div>
            {error && <p className="mt-2 text-red-400 break-words">{error}</p>}
            {warnings.length > 0 && (
              <details className="mt-2 text-amber-300">
                <summary className="cursor-pointer">{warnings.length} validator warning(s)</summary>
                <ul className="list-disc pl-5 text-xs">{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </details>
            )}
            {hasScenes && <p className="mt-2 text-slate-400">{scenes.length} scene(s) · {(total / FPS).toFixed(1)}s</p>}
            {activeScene?.ssml && (
              <details className="mt-2 text-slate-400">
                <summary className="cursor-pointer">Current narration SSML ({activeScene.node_id})</summary>
                <pre className="mt-1 whitespace-pre-wrap break-words text-[11px] text-slate-300">{activeScene.ssml}</pre>
              </details>
            )}
          </div>
        </div>
      </section>

      {/* Bottom-right: Remotion player */}
      <section className={`${cell} bg-black`}>
        <div className="flex-1 min-h-0 flex items-center justify-center p-2">
          {hasScenes ? (
            <Player
              key={runId}
              ref={playerRef}
              component={LessonComposition}
              inputProps={{ topic: graph?.course_topic ?? "", scenes }}
              durationInFrames={total}
              fps={FPS}
              compositionWidth={WIDTH}
              compositionHeight={HEIGHT}
              controls
              autoPlay
              style={{ height: "100%", aspectRatio: "16 / 9", maxWidth: "100%" }}
            />
          ) : (
            <p className="text-slate-500 text-sm">{graph ? "Click Generate Video to render the graph." : "Generate a graph first."}</p>
          )}
        </div>
      </section>
    </main>
  );
}
