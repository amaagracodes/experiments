"use client";
import { useEffect, useState } from "react";
import { Activity, FlaskConical, Settings2 } from "lucide-react";

type Info = { name: string; version: string };

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="min-h-0 flex flex-col border border-slate-700 rounded-lg overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-700 text-sm font-semibold text-slate-300">
        {icon}
        {title}
      </div>
      <div className="flex-1 p-4 text-sm text-slate-500">{children}</div>
    </section>
  );
}

export default function Home() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/info")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setInfo)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="h-screen flex flex-col p-4 gap-4">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-bold">CAL · Computerized Adaptive Learning Simulator</h1>
        <span className={`text-xs px-2 py-1 rounded-full ${info ? "bg-emerald-900 text-emerald-300" : error ? "bg-red-900 text-red-300" : "bg-slate-800 text-slate-400"}`}>
          {info ? `backend ${info.name} v${info.version}` : error ? `backend unreachable (${error})` : "connecting…"}
        </span>
      </header>
      <div className="flex-1 min-h-0 grid grid-cols-[320px_1fr] gap-4">
        <Panel title="Experiment setup" icon={<Settings2 size={16} />}>No configuration yet.</Panel>
        <div className="min-h-0 grid grid-rows-2 gap-4">
          <Panel title="Simulation" icon={<FlaskConical size={16} />}>Nothing to simulate yet.</Panel>
          <Panel title="Metrics" icon={<Activity size={16} />}>No runs yet.</Panel>
        </div>
      </div>
    </main>
  );
}
