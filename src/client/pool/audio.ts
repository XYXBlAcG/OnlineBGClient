type NoiseOptions = {
  type: BiquadFilterType;
  frequency: number;
  q?: number;
  toFrequency?: number;
  delay?: number;
};

type ToneOptions = {
  type: OscillatorType;
  from: number;
  to: number;
  duration: number;
  gain: number;
  delay?: number;
};

class PoolAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = 0.5;
  private enabled = true;
  private lastPocket = 0;
  private lastBallImpact = 0;
  private lastRailImpact = 0;

  configure(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  async unlock(): Promise<void> {
    if (!this.enabled || typeof AudioContext === "undefined") return;
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === "suspended") await this.context.resume();
      if (!this.noise) {
        const frames = Math.floor(this.context.sampleRate * 0.4);
        const buffer = this.context.createBuffer(
          1,
          frames,
          this.context.sampleRate,
        );
        const channel = buffer.getChannelData(0);
        for (let index = 0; index < frames; index++)
          channel[index] = Math.random() * 2 - 1;
        this.noise = buffer;
      }
    } catch {
      this.context = null;
      this.master = null;
      this.noise = null;
    }
  }

  strike(power: number) {
    const strength = Math.max(0, Math.min(1, power));
    if (!this.active()) return;
    const gain = (0.024 + strength * 0.03) * this.volume;
    this.tone({
      type: "sine",
      from: 132 + strength * 68,
      to: 50,
      duration: 0.082 + strength * 0.022,
      gain: gain * 0.78,
    });
    this.tone({
      type: "triangle",
      from: 480 + strength * 190,
      to: 215,
      duration: 0.028,
      gain: gain * 0.26,
    });
    this.noiseBurst(0.018 + strength * 0.014, gain * 0.8, {
      type: "bandpass",
      frequency: 1650 + strength * 1250,
      q: 0.9,
    });
  }

  pocket() {
    if (!this.active() || !this.volume) return;
    const now = performance.now();
    if (now - this.lastPocket < 80) return;
    this.lastPocket = now;
    this.tone({
      type: "sine",
      from: 112,
      to: 47,
      duration: 0.22,
      gain: 0.062 * this.volume,
    });
    this.tone({
      type: "triangle",
      from: 196,
      to: 92,
      duration: 0.085,
      gain: 0.018 * this.volume,
      delay: 0.018,
    });
    this.noiseBurst(0.16, 0.032 * this.volume, {
      type: "lowpass",
      frequency: 950,
      q: 0.6,
      toFrequency: 320,
    });
  }

  impact(kind: "ball" | "rail", intensity: number) {
    if (!this.active() || intensity <= 0) return;
    const strength = Math.min(1, intensity);
    const now = performance.now();
    if (kind === "ball") {
      if (now - this.lastBallImpact < 22) return;
      this.lastBallImpact = now;
      this.noiseBurst(0.021 + strength * 0.014, (0.017 + strength * 0.04) * this.volume, {
        type: "bandpass",
        frequency: 2500 + strength * 1800,
        q: 1.15,
      });
      this.tone({
        type: "triangle",
        from: 1050 + strength * 1050,
        to: 560,
        duration: 0.026,
        gain: (0.008 + strength * 0.02) * this.volume,
      });
      return;
    }
    if (now - this.lastRailImpact < 30) return;
    this.lastRailImpact = now;
    this.noiseBurst(0.036 + strength * 0.02, (0.013 + strength * 0.024) * this.volume, {
      type: "lowpass",
      frequency: 620,
      q: 0.75,
      toFrequency: 240,
    });
    this.tone({
      type: "triangle",
      from: 178,
      to: 96,
      duration: 0.058 + strength * 0.02,
      gain: (0.008 + strength * 0.017) * this.volume,
    });
  }

  private active() {
    return (
      this.enabled &&
      this.volume > 0 &&
      !!this.context &&
      this.context.state === "running"
    );
  }

  private connect(node: AudioNode) {
    const context = this.context;
    if (!context) return null;
    return node.connect(this.master ?? context.destination);
  }

  private tone({
    type,
    from,
    to,
    duration,
    gain,
    delay = 0,
  }: ToneOptions) {
    const context = this.context;
    if (!context || !this.enabled || !gain) return;
    try {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(1, from), start);
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(1, to),
        start + duration,
      );
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(gain, start + 0.002);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope);
      this.connect(envelope);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.012);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
      };
    } catch {
      this.context = null;
      this.master = null;
      this.noise = null;
    }
  }

  private noiseBurst(duration: number, gain: number, options: NoiseOptions) {
    const context = this.context;
    if (!context || !this.noise || !this.enabled || !gain) return;
    try {
      const start = context.currentTime + (options.delay ?? 0);
      const source = context.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = options.type;
      filter.Q.value = options.q ?? 0.8;
      filter.frequency.setValueAtTime(Math.max(1, options.frequency), start);
      if (options.toFrequency)
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(1, options.toFrequency),
          start + duration,
        );
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.linearRampToValueAtTime(gain, start + 0.0025);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter);
      filter.connect(envelope);
      this.connect(envelope);
      source.start(start, Math.random() * 0.25);
      source.stop(start + duration + 0.012);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        envelope.disconnect();
      };
    } catch {
      this.context = null;
      this.master = null;
      this.noise = null;
    }
  }
}

export const poolAudio = new PoolAudio();
