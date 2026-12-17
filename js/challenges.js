import { intervalBetween, label, spellTriad, triadLabel } from './theory.js';

export const BEAT_SECONDS = 0.75;

export const RHYTHM_BANK = {
  1: [
    [0, 1, 2, 3],
    [0, 1, 2],
    [0, 2],
    [0, 1, 3],
    [0, 2, 3],
  ],
  2: [
    [0, 0.5, 1, 2, 3],
    [0, 1, 1.5, 2, 3],
    [0, 1, 2, 2.5, 3],
    [0, 0.5, 1.5, 2, 3],
    [0, 1, 2, 3, 3.5],
  ],
  3: [
    [0, 1, 2, 2.5, 4, 5, 6, 7],
    [0, 0.5, 1, 2, 4, 4.5, 6, 7],
    [0, 1, 1.5, 2, 3, 4, 6, 6.5, 7],
    [0, 2, 2.5, 3, 4, 5, 5.5, 7],
  ],
};

const NOTE_POOL = {
  1: [60, 64, 67],
  2: [60, 62, 64, 65, 67, 69, 71, 72],
  3: [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71],
};

const INTERVAL_SEMIS = {
  1: [2, 4, 5, 7, 12],
  2: [1, 2, 3, 4, 5, 7, 9, 12],
  3: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

const CHORD_ROOTS = {
  1: ['C', 'F', 'G'],
  2: ['C', 'D', 'F', 'G', 'A'],
  3: ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'],
};

function pick(random, list) {
  const index = Math.min(list.length - 1, Math.max(0, Math.floor(random() * list.length)));
  return list[index];
}

export function makeChallenge(kind, level, random = Math.random) {
  const lv = Math.min(3, Math.max(1, level | 0));
  if (kind === 'notes') {
    const enabled = NOTE_POOL[lv].slice();
    const midi = pick(random, enabled);
    return { type: 'notes', level: lv, midi, ref: 60, enabled, label: label(midi, 'sharp') };
  }
  if (kind === 'intervals') {
    const semis = INTERVAL_SEMIS[lv];
    const semi = pick(random, semis);
    const roots = [60, 62, 64, 65].filter((root) => root + semi <= 84);
    const from = pick(random, roots);
    return {
      type: 'intervals',
      level: lv,
      from,
      to: from + semi,
      semi,
      name: intervalBetween(from, from + semi).name,
      choices: semis.map((item) => intervalBetween(0, item).name),
    };
  }
  if (kind === 'chords') {
    const quality = random() < 0.5 ? 'major' : 'minor';
    const tonic = pick(random, CHORD_ROOTS[lv]);
    const notes = spellTriad(tonic, quality, 4);
    const rolled = lv === 3 ? random() < 0.5 : false;
    return {
      type: 'chords',
      level: lv,
      tonic,
      quality,
      midis: notes.map((note) => note.midi),
      label: triadLabel(tonic, quality),
      rolled,
    };
  }
  if (kind === 'rhythm') {
    const beats = pick(random, RHYTHM_BANK[lv]).slice();
    return {
      type: 'rhythm',
      level: lv,
      beats,
      step: lv === 1 ? 1 : 0.5,
      lengthBeats: lv === 3 ? 8 : 4,
    };
  }
  throw new Error(`Unknown exercise ${kind}`);
}
