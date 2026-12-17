/**
 * Generative ambient music: moods, song form and melodic motifs.
 * Pure composition logic (no Web Audio here) – the engine renders the returned notes.
 */

export type MoodId = 'calm' | 'warm' | 'night' | 'dream' | 'city';

export interface Mood {
  bpm: number;
  /** two 4-chord sections (A and B), MIDI note numbers, lowest note = root */
  sections: [number[][], number[][]];
  /** melody notes (MIDI, ascending) */
  scale: number[];
  pad: { wave: 'sawtooth' | 'triangle'; cutoff: number };
  lead: 'bell' | 'soft';
  /** melody notes per bar (min, max) */
  density: [number, number];
  bass: boolean;
}

export const MOODS: Record<MoodId, Mood> = {
  // C major, the original menu music
  calm: {
    bpm: 50,
    sections: [
      [[48, 55, 59, 62, 64], [45, 52, 55, 59, 60], [41, 48, 52, 55, 57], [43, 50, 55, 57, 62]],
      [[41, 48, 52, 57, 64], [40, 47, 55, 59, 62], [38, 50, 53, 57, 64], [43, 50, 55, 57, 62]],
    ],
    scale: [60, 62, 64, 67, 69, 72, 74, 76, 79],
    pad: { wave: 'sawtooth', cutoff: 900 },
    lead: 'bell',
    density: [2, 5],
    bass: false,
  },
  // D major, warm and open – landscapes, nature, animals
  warm: {
    bpm: 56,
    sections: [
      [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [45, 52, 57, 59, 62]],
      [[43, 50, 54, 57, 62], [40, 47, 50, 54, 55], [47, 54, 57, 62, 64], [45, 52, 57, 59, 61]],
    ],
    scale: [62, 64, 66, 69, 71, 74, 76, 78, 81],
    pad: { wave: 'triangle', cutoff: 1300 },
    lead: 'soft',
    density: [2, 4],
    bass: true,
  },
  // A minor, slow and dark with sparse bells – sky, space
  night: {
    bpm: 44,
    sections: [
      [[45, 52, 55, 59, 60], [41, 48, 52, 57, 60], [38, 45, 48, 52, 53], [40, 47, 50, 55, 59]],
      [[48, 55, 59, 64, 67], [47, 55, 59, 62, 66], [45, 52, 55, 60, 64], [41, 48, 52, 55, 59]],
    ],
    scale: [57, 60, 62, 64, 67, 69, 71, 72, 76],
    pad: { wave: 'sawtooth', cutoff: 650 },
    lead: 'bell',
    density: [1, 3],
    bass: true,
  },
  // E-flat lydian, floating – fantasy
  dream: {
    bpm: 48,
    sections: [
      [[51, 58, 62, 65, 69], [51, 57, 60, 65, 69], [48, 55, 58, 62, 63], [44, 51, 55, 60, 63]],
      [[46, 53, 58, 60, 65], [43, 50, 53, 58, 62], [44, 51, 55, 58, 63], [46, 53, 55, 58, 62]],
    ],
    scale: [63, 65, 67, 69, 70, 72, 74, 75, 77, 79],
    pad: { wave: 'triangle', cutoff: 1500 },
    lead: 'bell',
    density: [3, 6],
    bass: false,
  },
  // F major with soft jazz colours – cities, art
  city: {
    bpm: 60,
    sections: [
      [[41, 48, 52, 55, 60], [45, 52, 55, 60, 64], [38, 48, 52, 53, 57], [48, 55, 58, 62, 65]],
      [[46, 53, 57, 60, 62], [45, 52, 55, 60, 64], [43, 50, 53, 57, 58], [48, 55, 58, 62, 65]],
    ],
    scale: [65, 67, 69, 72, 74, 77, 79, 81],
    pad: { wave: 'sawtooth', cutoff: 1100 },
    lead: 'soft',
    density: [3, 6],
    bass: true,
  },
};

/** Which mood fits a motif category (custom photos and the menu use "calm"). */
export function moodForCategory(category: string | undefined): MoodId {
  switch (category) {
    case 'landscape':
    case 'nature':
    case 'animals':
      return 'warm';
    case 'sky':
    case 'space':
      return 'night';
    case 'fantasy':
      return 'dream';
    case 'cities':
    case 'art':
      return 'city';
    default:
      return 'calm';
  }
}

/** Song form: A A B A (16 bars), then one breathing bar with only the pad. */
export const FORM = [0, 0, 1, 0];
export const CYCLE_BARS = FORM.length * 4 + 1;

export interface NoteEvent {
  kind: 'pad' | 'lead' | 'bass';
  /** start, seconds after the bar start */
  at: number;
  midi: number;
  dur: number;
}

export function barSeconds(mood: Mood): number {
  return (60 / mood.bpm) * 4;
}

interface Motif {
  pos: number[]; // eighth-note slots 0..7
  deg: number[]; // scale steps relative to the anchor note
}

function makeMotif(rnd: () => number, mood: Mood): Motif {
  const [lo, hi] = mood.density;
  const n = lo + Math.floor(rnd() * (hi - lo + 1));
  const slots = new Set<number>();
  while (slots.size < n) slots.add(Math.floor(rnd() * 8));
  const pos = [...slots].sort((a, b) => a - b);
  let d = 0;
  const deg = pos.map(() => (d += Math.floor(rnd() * 5) - 2));
  return { pos, deg };
}

/**
 * Notes for one bar. `bar` counts from the start of the current mood; `motifSeed`
 * picks the melody of each section, so a section's bars share one motif and repeat it
 * with small variations (bar 4 answers by mirroring the contour).
 */
export function composeBar(mood: Mood, bar: number, rnd: () => number, motifSeed: number): NoteEvent[] {
  const len = barSeconds(mood);
  const inCycle = bar % CYCLE_BARS;
  const ev: NoteEvent[] = [];
  if (inCycle === CYCLE_BARS - 1) {
    // breathing bar: tonic pad only
    for (const m of mood.sections[0][0]) ev.push({ kind: 'pad', at: 0, midi: m, dur: len * 1.05 });
    return ev;
  }
  const secIdx = Math.floor(inCycle / 4);
  const section = mood.sections[FORM[secIdx]];
  const step = inCycle % 4;
  const chord = section[step];
  for (const m of chord) ev.push({ kind: 'pad', at: 0, midi: m, dur: len * 1.05 });
  if (mood.bass) ev.push({ kind: 'bass', at: 0, midi: chord[0] - 12, dur: len * 0.95 });

  // motif: same within a section occurrence; seeded so A sections can return with their tune
  const cycle = Math.floor(bar / CYCLE_BARS);
  let s = (motifSeed * 7919 + FORM[secIdx] * 104729 + (secIdx === 3 ? 0 : cycle % 2) * 15485863) >>> 0;
  const seeded = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
  const motif = makeMotif(seeded, mood);
  const sc = mood.scale;
  // anchor: the scale note closest to the chord's top voice, an octave up
  const top = chord[chord.length - 1] + 12;
  let anchor = 0;
  for (let i = 1; i < sc.length; i++) if (Math.abs(sc[i] - top) < Math.abs(sc[anchor] - top)) anchor = i;
  const answer = step === 3;
  motif.pos.forEach((p, i) => {
    if (rnd() < 0.12) return; // breathe: drop a note now and then
    const d = answer ? -motif.deg[i] : motif.deg[i];
    const idx = Math.max(0, Math.min(sc.length - 1, anchor + d));
    const swing = p % 2 === 1 ? len / 8 * 0.08 : 0;
    ev.push({ kind: 'lead', at: p * (len / 8) + swing, midi: sc[idx] + (rnd() < 0.08 ? 12 : 0), dur: 2.2 });
  });
  return ev;
}
