import { parseSsml, type SpeechSegment } from "./ssml";

export interface NarratorOptions { voiceURI: string | null; rate: number; pitch: number; volume: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Speaks SSML through window.speechSynthesis, one utterance per styled segment. */
export class Narrator {
  private token = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  get supported() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  speak(ssmlOrText: string, opts: NarratorOptions) {
    if (!this.supported) return;
    this.stop();
    const my = ++this.token;
    const segs: SpeechSegment[] = ssmlOrText.trim().startsWith("<")
      ? parseSsml(ssmlOrText)
      : [{ text: ssmlOrText, rate: 1, pitch: 1, volume: 1, pauseAfterMs: 0 }];
    const voice = speechSynthesis.getVoices().find((v) => v.voiceURI === opts.voiceURI) ?? null;
    const next = (i: number) => {
      if (my !== this.token || i >= segs.length) return;
      const s = segs[i];
      const u = new SpeechSynthesisUtterance(s.text);
      if (voice) { u.voice = voice; u.lang = voice.lang; }
      u.rate = clamp(s.rate * opts.rate, 0.1, 4);
      u.pitch = clamp(s.pitch * opts.pitch, 0, 2);
      u.volume = clamp(s.volume * opts.volume, 0, 1);
      u.onend = () => {
        if (my !== this.token) return;
        this.timer = setTimeout(() => next(i + 1), s.pauseAfterMs);
      };
      u.onerror = u.onend;
      speechSynthesis.speak(u);
    };
    next(0);
  }

  pause() { if (this.supported) speechSynthesis.pause(); }
  resume() { if (this.supported) speechSynthesis.resume(); }

  stop() {
    this.token++;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.supported) speechSynthesis.cancel();
  }
}
