import { contactNoise, type TableCue, type TableEffect } from "./table-cues";
export type Cue =
  | "message"
  | "turn"
  | "phase"
  | "finish"
  | "reject"
  | "interaction"
  | "achievement";
const notes: Record<Cue, number[]> = {
  message: [680],
  turn: [523, 784],
  phase: [440, 554],
  finish: [523, 659, 784],
  reject: [220, 165],
  interaction: [740],
  achievement: [784, 1047, 1319, 1568],
};
export class CuePlayer {
  private context: AudioContext | null = null;
  private lastAt = -Infinity;
  private volume = 0.5;
  private ducked = false;
  setDucked(ducked: boolean): void {
    this.ducked = ducked;
  }
  constructor(private create: () => AudioContext = () => new AudioContext()) {}
  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }
  async unlock(): Promise<void> {
    this.context ??= this.create();
    if (this.context.state === "suspended") await this.context.resume();
  }
  private materials = new Map<TableEffect, AudioBuffer>();
  contacts(cues: TableCue[], volume: number, rate = 1) {
    const ctx = this.context;
    if (
      !ctx ||
      ctx.state !== "running" ||
      volume <= 0 ||
      (typeof document !== "undefined" && document.hidden)
    )
      return;
    const pending = new Set<AudioBufferSourceNode>();
    const now = ctx.currentTime;
    for (const { kind, level, ms, pan } of cues) {
      let buffer = this.materials.get(kind);
      if (!buffer) {
        const data = contactNoise(kind, ctx.sampleRate);
        buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
        buffer.getChannelData(0).set(data);
        this.materials.set(kind, buffer);
      }
      const source = ctx.createBufferSource(),
        gain = ctx.createGain();
      source.buffer = buffer;
      source.connect(gain);
      const panner = ctx.createStereoPanner?.();
      if (panner) {
        panner.pan.value = pan;
        gain.connect(panner);
        panner.connect(ctx.destination);
      } else gain.connect(ctx.destination);
      gain.gain.value =
        0.64 * Math.min(1, volume) * level * (this.ducked ? 0.25 : 1);
      source.onended = () => {
        pending.delete(source);
        source.disconnect();
        gain.disconnect();
        panner?.disconnect();
      };
      pending.add(source);
      source.start(now + ms / 1000 / Math.max(0.25, Math.min(4, rate)));
    }
    return () => {
      for (const source of pending) source.stop();
      pending.clear();
    };
  }
  play(kind: Cue, volume = this.volume): void {
    if (!volume || (typeof document !== "undefined" && document.hidden)) return;
    const context = this.context;
    if (
      !context ||
      context.state !== "running" ||
      context.currentTime - this.lastAt < 0.25
    )
      return;
    this.lastAt = context.currentTime;
    notes[kind].forEach((note, index) => {
      const oscillator = context.createOscillator(),
        gain = context.createGain();
      const start = context.currentTime + index * 0.1;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.frequency.value = note;
      gain.gain.setValueAtTime(
        0.055 * volume * (this.ducked ? 0.25 : 1),
        start,
      );
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      oscillator.start(start);
      oscillator.stop(start + 0.15);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    });
  }
}
export const cuePlayer = new CuePlayer();
