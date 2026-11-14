// Âm thanh của 365 Word Quest: tổng hợp bằng Web Audio API (không có file âm thanh → không phải tải gì thêm).
// AudioContext chỉ được tạo sau thao tác đầu tiên của người chơi (chính sách autoplay của trình duyệt).

export type Sfx = "select" | "deselect" | "invalid" | "attack" | "crit" | "hurt" | "heal" | "gem" | "potion" | "scramble" | "victory" | "defeat" | "levelUp" | "click";

type Note = { f: number; t: number; d: number; type?: OscillatorType; g?: number };

const SFX: Record<Sfx, Note[]> = {
  click: [{ f: 660, t: 0, d: 0.05, type: "triangle", g: 0.15 }],
  select: [{ f: 740, t: 0, d: 0.06, type: "triangle", g: 0.18 }],
  deselect: [{ f: 520, t: 0, d: 0.06, type: "triangle", g: 0.15 }],
  invalid: [{ f: 180, t: 0, d: 0.12, type: "square", g: 0.12 }, { f: 140, t: 0.1, d: 0.14, type: "square", g: 0.12 }],
  attack: [{ f: 320, t: 0, d: 0.08, type: "sawtooth", g: 0.18 }, { f: 160, t: 0.06, d: 0.16, type: "sawtooth", g: 0.16 }],
  crit: [{ f: 440, t: 0, d: 0.08, type: "sawtooth", g: 0.2 }, { f: 880, t: 0.07, d: 0.12, type: "square", g: 0.14 }, { f: 220, t: 0.12, d: 0.2, type: "sawtooth", g: 0.18 }],
  hurt: [{ f: 200, t: 0, d: 0.14, type: "square", g: 0.16 }, { f: 120, t: 0.1, d: 0.2, type: "square", g: 0.14 }],
  heal: [{ f: 523, t: 0, d: 0.12, g: 0.14 }, { f: 659, t: 0.1, d: 0.12, g: 0.14 }, { f: 784, t: 0.2, d: 0.2, g: 0.14 }],
  gem: [{ f: 1046, t: 0, d: 0.1, type: "triangle", g: 0.14 }, { f: 1318, t: 0.08, d: 0.18, type: "triangle", g: 0.12 }],
  potion: [{ f: 392, t: 0, d: 0.1, g: 0.14 }, { f: 587, t: 0.08, d: 0.18, g: 0.14 }],
  scramble: [{ f: 300, t: 0, d: 0.05, type: "triangle", g: 0.12 }, { f: 420, t: 0.05, d: 0.05, type: "triangle", g: 0.12 }, { f: 360, t: 0.1, d: 0.08, type: "triangle", g: 0.12 }],
  victory: [{ f: 523, t: 0, d: 0.15, g: 0.16 }, { f: 659, t: 0.15, d: 0.15, g: 0.16 }, { f: 784, t: 0.3, d: 0.15, g: 0.16 }, { f: 1046, t: 0.45, d: 0.4, g: 0.16 }],
  defeat: [{ f: 392, t: 0, d: 0.25, g: 0.14 }, { f: 330, t: 0.25, d: 0.25, g: 0.14 }, { f: 262, t: 0.5, d: 0.5, g: 0.14 }],
  levelUp: [{ f: 523, t: 0, d: 0.1, type: "square", g: 0.1 }, { f: 659, t: 0.1, d: 0.1, type: "square", g: 0.1 }, { f: 784, t: 0.2, d: 0.1, type: "square", g: 0.1 }, { f: 1046, t: 0.3, d: 0.1, type: "square", g: 0.1 }, { f: 1318, t: 0.4, d: 0.35, type: "square", g: 0.1 }],
};

/** Vòng hợp âm nhẹ cho nhạc nền (A minor – F – C – G), chơi lặp lại. */
const PROGRESSION = [
  [220, 261.6, 329.6],
  [174.6, 220, 261.6],
  [130.8, 164.8, 196],
  [196, 246.9, 293.7],
];

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private settings = { sound: true, music: true, volume: 0.6 };

  configure(settings: { sound: boolean; music: boolean; volume: number }) {
    this.settings = settings;
    if (this.master) this.master.gain.value = settings.volume;
    if (!settings.music) this.stopMusic();
  }

  /** Gọi trong một thao tác của người chơi (click / phím) để trình duyệt cho phép phát âm thanh. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.settings.volume;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  play(name: Sfx) {
    if (!this.settings.sound || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    for (const n of SFX[name]) this.tone(n.f, now + n.t, n.d, n.type ?? "sine", n.g ?? 0.15, this.master);
  }

  private tone(freq: number, start: number, duration: number, type: OscillatorType, gain: number, out: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g).connect(out);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  startMusic() {
    if (!this.settings.music || !this.ctx || !this.master || this.musicTimer) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.05;
    this.musicGain.connect(this.master);
    let step = 0;
    const playChord = () => {
      if (!this.ctx || !this.musicGain) return;
      const chord = PROGRESSION[step % PROGRESSION.length];
      const now = this.ctx.currentTime;
      chord.forEach((f, i) => this.tone(f, now + i * 0.04, 3.6, "sine", 0.5, this.musicGain!));
      step += 1;
    };
    playChord();
    this.musicTimer = setInterval(playChord, 3500);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicGain?.disconnect();
    this.musicGain = null;
  }
}

export const audio = new AudioManager();
