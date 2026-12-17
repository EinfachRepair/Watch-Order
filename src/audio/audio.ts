/**
 * Sound engine: every sound effect and the ambient music are synthesised at runtime with the
 * Web Audio API – no third-party audio files, so there are no licensing questions.
 */
import { MOODS, composeBar, barSeconds, type MoodId } from './music';

export type Sfx = 'pick' | 'drop' | 'snap' | 'lock' | 'rotate' | 'complete' | 'ui' | 'achievement' | 'lose' | 'box' | 'hint' | 'coin';

/** Background music sits ~4 dB under the interaction sounds at equal slider positions. */
const MUSIC_TRIM = 0.6;

export class AudioEngine {
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private sfxGain!: GainNode;
  private musicGain!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private musicTimer: number | null = null;
  private nextBar = 0;
  private bar = 0;
  private mood: MoodId = 'calm';
  private pendingMood: MoodId | null = null;
  private motifSeed = Math.floor(Math.random() * 1e9);
  private sfxVol = 0.8;
  private musicVol = 0.45;
  private musicWanted = false;
  private lastPlay = new Map<Sfx, number>();

  /** Must be called from a user gesture (browser autoplay policies). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx instanceof AudioContext && this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.attach(new AC());
  }

  /** Builds the mixing graph on a context (an OfflineAudioContext is used by the sound tests). */
  attach(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.master);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicVol * MUSIC_TRIM;
    this.musicGain.connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.2, 2.4);
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.5;
    this.reverbSend.connect(this.reverb).connect(this.master);
    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.musicWanted) this.startMusic();
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(sfx, t, 0.05);
    this.musicGain.gain.setTargetAtTime(music * MUSIC_TRIM, t, 0.3);
  }

  private noise(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, dest: AudioNode = this.sfxGain): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private tone(t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', glideTo?: number, reverb = 0): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain);
    if (reverb) {
      const s = ctx.createGain();
      s.gain.value = reverb;
      g.connect(s).connect(this.reverbSend);
    }
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private bell(t: number, freq: number, dur: number, gain: number, dest: 'sfx' | 'music' = 'sfx'): void {
    const ctx = this.ctx!;
    const out = dest === 'sfx' ? this.sfxGain : this.musicGain;
    for (const [mul, a] of [[1, 1], [2.01, 0.35], [3.98, 0.12]] as [number, number][]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mul;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * a, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / mul);
      o.connect(g).connect(out);
      const s = ctx.createGain();
      s.gain.value = 0.5;
      g.connect(s).connect(this.reverbSend);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }

  play(name: Sfx): void {
    if (!this.ctx || this.sfxVol <= 0) return;
    const now = this.ctx.currentTime;
    const last = this.lastPlay.get(name) ?? -Infinity;
    if (now - last < 0.03) return;
    this.lastPlay.set(name, now);
    const t = now + 0.005;
    const r = () => 0.9 + Math.random() * 0.2;
    switch (name) {
      case 'pick':
        this.noise(t, 0.035, 'highpass', 2500 * r(), 0.7, 0.45);
        this.tone(t, 520 * r(), 0.05, 0.1, 'triangle');
        break;
      case 'drop':
        // soft wooden knock: filtered noise + low body
        this.noise(t, 0.07, 'lowpass', 700 * r(), 0.8, 0.8);
        this.tone(t, 170 * r(), 0.12, 0.12, 'sine', 120);
        break;
      case 'snap': {
        this.noise(t, 0.03, 'bandpass', 3200 * r(), 1.5, 0.5);
        this.noise(t + 0.018, 0.04, 'bandpass', 1800 * r(), 1.2, 0.35);
        this.tone(t, 950 * r(), 0.09, 0.12, 'triangle', 620);
        const penta = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        this.bell(t + 0.02, penta[Math.floor(Math.random() * penta.length)], 0.9, 0.05);
        break;
      }
      case 'lock':
        this.noise(t, 0.05, 'bandpass', 1400, 1.2, 0.5);
        this.tone(t, 400, 0.18, 0.18, 'triangle', 300);
        this.bell(t + 0.03, 783.99, 1.4, 0.07);
        break;
      case 'rotate':
        this.noise(t, 0.12, 'bandpass', 1200 * r(), 2, 0.45);
        this.tone(t, 660 * r(), 0.05, 0.04, 'triangle', 880);
        break;
      case 'box':
        this.noise(t, 0.08, 'lowpass', 1200, 1, 0.5);
        this.tone(t, 300, 0.1, 0.13, 'sine', 220);
        break;
      case 'ui':
        this.tone(t, 880, 0.06, 0.13, 'sine', 1200);
        break;
      case 'hint':
        this.bell(t, 1046.5, 0.8, 0.07);
        this.bell(t + 0.12, 1318.5, 0.8, 0.06);
        break;
      case 'coin':
        this.tone(t, 1318.5, 0.08, 0.08, 'square');
        this.tone(t + 0.07, 1975.5, 0.25, 0.06, 'square');
        break;
      case 'achievement':
        [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => this.bell(t + i * 0.11, f, 1.6, 0.09));
        break;
      case 'complete': {
        const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
        chord.forEach((f, i) => this.bell(t + i * 0.085, f, 2.8, 0.1));
        this.noise(t + 0.5, 1.6, 'highpass', 6000, 0.5, 0.05);
        break;
      }
      case 'lose':
        [523.25, 466.16, 392, 349.23].forEach((f, i) => this.bell(t + i * 0.16, f, 1.2, 0.07));
        break;
    }
  }

  // ---------- generative ambient music ----------
  startMusic(): void {
    this.musicWanted = true;
    if (!this.ctx || this.musicTimer !== null) return;
    this.nextBar = this.ctx.currentTime + 0.2;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 250);
  }

  stopMusic(): void {
    this.musicWanted = false;
    if (this.musicTimer !== null) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  /** Switches the music mood; takes effect on the next bar line, so the change is musical. */
  setMood(m: MoodId): void {
    if (m === this.mood && this.pendingMood === null) return;
    this.pendingMood = m === this.mood ? null : m;
  }

  currentMood(): MoodId {
    return this.pendingMood ?? this.mood;
  }

  /** Schedules music bars up to `until` (seconds, context time). */
  scheduleMusic(until?: number): void {
    const ctx = this.ctx;
    if (!ctx || this.musicVol <= 0) return;
    const horizon = until ?? ctx.currentTime + 1.5;
    while (this.nextBar < horizon) {
      if (this.pendingMood) {
        this.mood = this.pendingMood;
        this.pendingMood = null;
        this.bar = 0;
        this.motifSeed = Math.floor(Math.random() * 1e9);
      }
      const mood = MOODS[this.mood];
      const t = this.nextBar;
      for (const e of composeBar(mood, this.bar, Math.random, this.motifSeed)) {
        const f = midi(e.midi);
        if (e.kind === 'pad') this.pad(t + e.at, f, e.dur, mood.pad.wave, mood.pad.cutoff);
        else if (e.kind === 'bass') this.bass(t + e.at, f, e.dur);
        else if (mood.lead === 'bell') this.pluck(t + e.at, f);
        else this.soft(t + e.at, f, e.dur);
      }
      this.nextBar += barSeconds(mood);
      this.bar++;
    }
  }

  private pad(t: number, freq: number, dur: number, wave: OscillatorType = 'sawtooth', cutoff = 900): void {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    f.Q.value = 0.3;
    f.connect(g).connect(this.musicGain);
    const s = ctx.createGain();
    s.gain.value = 0.6;
    g.connect(s).connect(this.reverbSend);
    for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.value = freq;
      o.detune.value = det;
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.1);
    }
  }

  /** Round sub bass under the chord root. */
  private bass(t: number, freq: number, dur: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.04, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.1);
  }

  /** Soft, piano-like lead: sine with a quiet triangle an octave up, gentle attack. */
  private soft(t: number, freq: number, dur: number): void {
    const ctx = this.ctx!;
    for (const [mul, a, type] of [[1, 1, 'sine'], [2, 0.18, 'triangle']] as [number, number, OscillatorType][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * mul;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.04 * a, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.9);
      o.connect(g).connect(this.musicGain);
      const s = ctx.createGain();
      s.gain.value = 0.45;
      g.connect(s).connect(this.reverbSend);
      o.start(t);
      o.stop(t + dur);
    }
  }

  private pluck(t: number, freq: number): void {
    this.bell(t, freq, 2.2, 0.035, 'music');
  }
}

function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

export const audio = new AudioEngine();
