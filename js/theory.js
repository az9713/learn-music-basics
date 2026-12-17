/** Pure music theory. No browser APIs. */

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const NATURAL_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1];
export const MINOR_STEPS = [2, 1, 2, 2, 1, 2, 2];
export const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

const SHARP_LETTER = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
const SHARP_ACC = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const FLAT_LETTER = ['C', 'D', 'D', 'E', 'E', 'F', 'G', 'G', 'A', 'A', 'B', 'B'];
const FLAT_ACC = [0, -1, 0, -1, 0, 0, -1, 0, -1, 0, -1, 0];

export const INTERVALS = [
  { semi: 0, name: 'Unison', short: 'P1' },
  { semi: 1, name: 'Minor 2nd', short: 'm2' },
  { semi: 2, name: 'Major 2nd', short: 'M2' },
  { semi: 3, name: 'Minor 3rd', short: 'm3' },
  { semi: 4, name: 'Major 3rd', short: 'M3' },
  { semi: 5, name: 'Perfect 4th', short: 'P4' },
  { semi: 6, name: 'Tritone', short: 'TT' },
  { semi: 7, name: 'Perfect 5th', short: 'P5' },
  { semi: 8, name: 'Minor 6th', short: 'm6' },
  { semi: 9, name: 'Major 6th', short: 'M6' },
  { semi: 10, name: 'Minor 7th', short: 'm7' },
  { semi: 11, name: 'Major 7th', short: 'M7' },
  { semi: 12, name: 'Octave', short: 'P8' },
];

const COUNT_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];

export function patternString(steps) {
  return steps.map((step) => (step === 1 ? 'H' : 'W')).join(' ');
}

export function halfStepPlaces(mode = 'major') {
  const steps = mode === 'minor' ? MINOR_STEPS : MAJOR_STEPS;
  const bits = [];
  steps.forEach((step, index) => {
    if (step === 1) bits.push(`${index + 1} and ${index + 2}`);
  });
  if (bits.length === 2) return `Between ${bits[0]}, and ${bits[1]}`;
  return bits.join(', ');
}

export const FACTS = {
  alphabetSize: String(LETTERS.length),
  nextAfterG: 'A',
  landmarkC: 'C',
  pitchDef: 'How high or low a sound is',
  octaveDef: 'The same letter name, higher or lower',
  middleC: 'C4',
  octaveApart: 'One octave apart',
  octaveNumberMeans: 'Which octave the C is in',
  wholeStepMakeup: 'Two half steps',
  sharpDef: 'Raises a note by one half step',
  flatDef: 'Lowers a note by one half step',
  staffLines: '5',
  trebleLandmark: 'G4',
  trebleSpaces: 'F A C E',
  bassLandmark: 'F3',
  bassLines: 'G B D F A',
  bassSpaces: 'A C E G',
  quarterBeats: '1 beat',
  wholeQuarters: '4',
  eighthBeats: 'Half a beat',
  restDef: 'A silence with a length',
  topNumber: 'How many beats are in a measure',
  bottomQuarter: 'The quarter note gets one beat',
  commonTime: 'Common time',
  threeBeats: '3',
  keySigPlace: 'After the clef, at the start of the staff',
  sharpOrder: SHARP_ORDER.join(' '),
  flatOrder: FLAT_ORDER.join(' '),
  intervalDef: 'The distance between two notes',
  triadCount: '3 notes',
  minorChange: 'Lowers the middle note by a half step',
  majorPattern: patternString(MAJOR_STEPS),
  minorPattern: patternString(MINOR_STEPS),
};

export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function pcOf(midi) {
  return ((midi % 12) + 12) % 12;
}

export function octaveOf(midi) {
  return Math.floor(midi / 12) - 1;
}

export function isWhite(midi) {
  return SHARP_ACC[pcOf(midi)] === 0;
}

export function formatSpelled(letter, acc, octave = null) {
  const mark = acc === 1 ? '♯' : acc === -1 ? '♭' : acc === 2 ? '♯♯' : acc === -2 ? '♭♭' : '';
  if (octave == null || octave === '') return `${letter}${mark}`;
  return `${letter}${mark}${octave}`;
}

export function label(midi, spell = 'sharp') {
  const pc = pcOf(midi);
  const octave = octaveOf(midi);
  if (spell === 'flat') return formatSpelled(FLAT_LETTER[pc], FLAT_ACC[pc], octave);
  return formatSpelled(SHARP_LETTER[pc], SHARP_ACC[pc], octave);
}

const INTERVAL_LETTER_STEPS = {
  1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 5, 9: 5, 10: 6, 11: 6, 12: 7,
};

export function spellIntervalUpper(fromMidi, semitones) {
  const steps = INTERVAL_LETTER_STEPS[semitones];
  if (steps == null) throw new Error(`No spelling for ${semitones} semitones`);
  const lower = spellMidi(fromMidi, 'sharp');
  const letter = LETTERS[(LETTERS.indexOf(lower.letter) + steps) % 7];
  return chooseSpelling(letter, fromMidi + semitones);
}

export function indefiniteArticle(phrase) {
  return /^[aeiou]/i.test(String(phrase).trim()) ? 'an' : 'a';
}

export function parseTonic(name) {
  const clean = String(name).trim().replace('♯', '#').replace('♭', 'b');
  const letter = clean[0] ? clean[0].toUpperCase() : '';
  if (!LETTERS.includes(letter)) throw new Error(`Unknown note name: ${name}`);
  let acc = 0;
  if (clean[1] === '#') acc = 1;
  else if (clean[1] === 'b') acc = -1;
  const pc = (NATURAL_PC[letter] + acc + 12) % 12;
  return { letter, acc, pc };
}

export function tonicToken(note) {
  return note.letter + (note.acc === 1 ? '#' : note.acc === -1 ? 'b' : '');
}

function chooseSpelling(letter, midi) {
  const nat = NATURAL_PC[letter];
  const guess = octaveOf(midi);
  for (const octave of [guess - 1, guess, guess + 1]) {
    const naturalMidi = (octave + 1) * 12 + nat;
    const acc = midi - naturalMidi;
    if (acc >= -2 && acc <= 2) return { letter, acc, midi, octave };
  }
  throw new Error(`Could not spell ${letter} at MIDI ${midi}`);
}

export function spellScaleFrom(tonic, mode = 'major', octave = 4) {
  const parsed = typeof tonic === 'string' ? parseTonic(tonic) : tonic;
  const steps = mode === 'minor' ? MINOR_STEPS : MAJOR_STEPS;
  const startLetter = LETTERS.indexOf(parsed.letter);
  let midi = (octave + 1) * 12 + parsed.pc;
  const notes = [{
    letter: parsed.letter,
    acc: parsed.acc,
    midi,
    octave,
  }];
  for (let i = 0; i < 7; i += 1) {
    midi += steps[i];
    const letter = LETTERS[(startLetter + i + 1) % 7];
    notes.push(chooseSpelling(letter, midi));
  }
  return notes;
}

export function scaleNameList(tonic, mode = 'major') {
  return spellScaleFrom(tonic, mode, 4).map((note) => formatSpelled(note.letter, note.acc)).join(' ');
}

export function prettyKey(tonic, mode = 'major') {
  const scale = spellScaleFrom(tonic, mode, 4);
  const name = formatSpelled(scale[0].letter, scale[0].acc);
  return `${name} ${mode}`;
}

export function scaleSpellings(tonic, mode = 'major') {
  const notes = spellScaleFrom(tonic, mode, 4).slice(0, 7);
  const byPc = new Map(notes.map((note) => [pcOf(note.midi), note]));
  const prefer = notes.some((note) => note.acc < 0) ? 'flat' : 'sharp';
  return { notes, byPc, prefer, rootPc: pcOf(notes[0].midi) };
}

export function keySignatureFor(tonic, mode = 'major') {
  let majorTonic = tonic;
  if (mode === 'minor') {
    const minor = spellScaleFrom(tonic, 'minor', 4);
    majorTonic = tonicToken(minor[2]);
  }
  const scale = spellScaleFrom(majorTonic, 'major', 4).slice(0, 7);
  const altered = scale.filter((note) => note.acc !== 0);
  const majorName = prettyKey(majorTonic, 'major');
  if (altered.length === 0) {
    return {
      count: 0,
      kind: 'none',
      notes: [],
      summary: 'No sharps or flats',
      majorName,
      prefer: 'sharp',
    };
  }
  const kind = altered[0].acc > 0 ? 'sharp' : 'flat';
  const order = kind === 'sharp' ? SHARP_ORDER : FLAT_ORDER;
  const sorted = [...altered].sort((a, b) => order.indexOf(a.letter) - order.indexOf(b.letter));
  const notes = sorted.map((note) => formatSpelled(note.letter, note.acc));
  const count = notes.length;
  const word = COUNT_WORDS[count] || String(count);
  const noun = count === 1 ? kind : `${kind}s`;
  return {
    count: kind === 'flat' ? -count : count,
    kind,
    notes,
    summary: `${word} ${noun}: ${notes.join(', ')}`,
    majorName,
    prefer: kind === 'flat' ? 'flat' : 'sharp',
  };
}

export function spellTriad(tonic, quality = 'major', octave = 4) {
  const parsed = parseTonic(tonic);
  const gaps = quality === 'minor' ? [3, 4] : [4, 3];
  const startLetter = LETTERS.indexOf(parsed.letter);
  let midi = (octave + 1) * 12 + parsed.pc;
  const notes = [{ letter: parsed.letter, acc: parsed.acc, midi, octave }];
  for (let i = 0; i < 2; i += 1) {
    midi += gaps[i];
    const letter = LETTERS[(startLetter + (i + 1) * 2) % 7];
    notes.push(chooseSpelling(letter, midi));
  }
  return notes;
}

export function triadLabel(tonic, quality = 'major') {
  return spellTriad(tonic, quality).map((note) => formatSpelled(note.letter, note.acc)).join(' ');
}

export function chordSpellings(tonic, quality = 'major') {
  const notes = spellTriad(tonic, quality, 4);
  const byPc = new Map(notes.map((note) => [pcOf(note.midi), note]));
  const prefer = notes.some((note) => note.acc < 0) ? 'flat' : 'sharp';
  return { notes, byPc, prefer, rootPc: pcOf(notes[0].midi) };
}

const DEGREE_INDEX = { I: 0, ii: 1, iii: 2, IV: 3, V: 4, vi: 5, vii: 6 };
const DEGREE_QUALITY = { I: 'major', ii: 'minor', iii: 'minor', IV: 'major', V: 'major', vi: 'minor', vii: 'minor' };

export function degreeChord(tonic, numeral) {
  const scale = spellScaleFrom(tonic, 'major', 4);
  const root = scale[DEGREE_INDEX[numeral]];
  const quality = DEGREE_QUALITY[numeral];
  return {
    root,
    quality,
    label: triadLabel(tonicToken(root), quality, root.octave),
    pretty: `${formatSpelled(root.letter, root.acc)} ${quality}`,
  };
}

export function relativeMinorName(majorTonic) {
  const sixth = spellScaleFrom(majorTonic, 'major', 4)[5];
  return `${formatSpelled(sixth.letter, sixth.acc)} minor`;
}

export function intervalBetween(from, to) {
  const semi = Math.abs(to - from);
  const within = semi > 12 ? semi % 12 : semi;
  const simple = within === 0 && semi > 0 ? 12 : within;
  const found = INTERVALS.find((item) => item.semi === simple);
  return {
    semi,
    simple,
    name: found ? found.name : `${semi} half steps`,
    short: found ? found.short : String(semi),
  };
}

export function stepName(from, to) {
  const semi = Math.abs(to - from);
  if (semi === 1) return 'Half step';
  if (semi === 2) return 'Whole step';
  return `${semi} half steps`;
}

export function diatonicIndex(letter, octave) {
  return octave * 7 + LETTERS.indexOf(letter);
}

export function spellMidi(midi, prefer = 'sharp') {
  const pc = pcOf(midi);
  const octave = octaveOf(midi);
  if (prefer === 'flat') return { letter: FLAT_LETTER[pc], acc: FLAT_ACC[pc], octave, midi };
  return { letter: SHARP_LETTER[pc], acc: SHARP_ACC[pc], octave, midi };
}

export function staffPos(letter, octave, clef = 'treble') {
  const index = diatonicIndex(letter, octave);
  if (clef === 'bass') return index - diatonicIndex('G', 2);
  return index - diatonicIndex('E', 4);
}

export function describeStaffPosition(letter, octave, clef = 'treble') {
  const pos = staffPos(letter, octave, clef);
  let phrase;
  if (pos >= 0 && pos <= 8 && pos % 2 === 0) phrase = `line ${pos / 2 + 1} from the bottom`;
  else if (pos >= 1 && pos <= 7 && pos % 2 === 1) phrase = `space ${(pos + 1) / 2} from the bottom`;
  else if (pos < 0 && pos % 2 === 0) phrase = `ledger line ${-pos / 2} below the staff`;
  else if (pos > 8 && pos % 2 === 0) phrase = `ledger line ${(pos - 8) / 2} above the staff`;
  else if (pos === -1) phrase = 'the space just below the staff';
  else if (pos === 9) phrase = 'the space just above the staff';
  else if (pos < 0) phrase = 'below the staff';
  else phrase = 'above the staff';
  return { pos, phrase };
}

export function labelMidi(midi, spelling) {
  if (spelling && spelling.byPc) {
    const hit = spelling.byPc.get(pcOf(midi));
    if (hit) return formatSpelled(hit.letter, hit.acc, octaveOf(midi));
    return label(midi, spelling.prefer || 'sharp');
  }
  return label(midi, spelling || 'sharp');
}

export function gradeQuiz(questions, selected) {
  let correct = 0;
  questions.forEach((question, index) => {
    if (selected[index] === question.answer) correct += 1;
  });
  const total = questions.length;
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  return { correct, total, percent };
}

export function gradeRhythm(expected, actual, tolerance = 0.22) {
  const used = new Set();
  let hits = 0;
  expected.forEach((beat) => {
    let best = -1;
    let bestDist = tolerance + 1e-9;
    actual.forEach((tap, index) => {
      if (used.has(index)) return;
      const dist = Math.abs(tap - beat);
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist;
        best = index;
      }
    });
    if (best >= 0) {
      used.add(best);
      hits += 1;
    }
  });
  const extras = actual.length - used.size;
  const total = expected.length;
  const raw = hits - extras;
  const percent = total === 0 ? 0 : Math.max(0, Math.round((raw / total) * 100));
  return { hits, extras, total, percent };
}

export function expectedAnswer(question) {
  const spec = question.verify;
  if (!spec) throw new Error('Question is missing verify');
  switch (spec.op) {
    case 'fact':
      if (!(spec.key in FACTS)) throw new Error(`Unknown fact ${spec.key}`);
      return FACTS[spec.key];
    case 'midi':
      return label(spec.midi, spec.spell || 'sharp');
    case 'semitones':
      return String(Math.abs(spec.to - spec.from));
    case 'interval':
      return intervalBetween(spec.from, spec.to).name;
    case 'step':
      return stepName(spec.from, spec.to);
    case 'pattern':
      return patternString(spec.mode === 'minor' ? MINOR_STEPS : MAJOR_STEPS);
    case 'half-places':
      return halfStepPlaces(spec.mode || 'major');
    case 'sig':
      return keySignatureFor(spec.tonic, spec.mode || 'major').summary;
    case 'triad':
      return triadLabel(spec.tonic, spec.quality || 'major');
    case 'degree':
      return degreeChord(spec.tonic, spec.numeral).pretty;
    case 'relative':
      return relativeMinorName(spec.tonic);
    case 'enharmonic':
      return label(spec.midi, spec.spell || 'flat');
    case 'scale':
      return scaleNameList(spec.tonic, spec.mode || 'major');
    case 'pairs': {
      const hits = spec.pairs.filter((pair) => Math.abs(pair.to - pair.from) === spec.semi);
      if (hits.length !== 1) throw new Error('A pair question needs exactly one matching distance');
      return hits[0].label;
    }
    default:
      throw new Error(`Unknown verify op ${spec.op}`);
  }
}

export function assertQuestion(question, where = 'question') {
  if (!question.prompt || question.explain.length < 20) {
    throw new Error(`${where}: prompt and explanation are required`);
  }
  if (!Array.isArray(question.choices) || question.choices.length < 3) {
    throw new Error(`${where}: need at least 3 choices`);
  }
  const unique = new Set(question.choices);
  if (unique.size !== question.choices.length) throw new Error(`${where}: duplicate choices`);
  if (!Number.isInteger(question.answer) || question.answer < 0 || question.answer >= question.choices.length) {
    throw new Error(`${where}: answer index is out of range`);
  }
  const expected = expectedAnswer(question);
  if (question.choices[question.answer] !== expected) {
    throw new Error(`${where}: choice "${question.choices[question.answer]}" !== "${expected}"`);
  }
  if (question.verify.op === 'pairs') {
    question.verify.pairs.forEach((pair, index) => {
      if (question.choices[index] !== pair.label) {
        throw new Error(`${where}: pair label drift at ${index}`);
      }
    });
  }
  if (question.type === 'staff') {
    const spelled = spellMidi(question.midi, 'sharp');
    if (label(question.midi) !== question.choices[question.answer]) {
      throw new Error(`${where}: staff midi does not match the named note`);
    }
    if (!question.clef) throw new Error(`${where}: staff question needs a clef`);
    if (!Number.isFinite(staffPos(spelled.letter, spelled.octave, question.clef))) {
      throw new Error(`${where}: staff position failed`);
    }
  }
}

export function assertFacts() {
  if (FACTS.alphabetSize !== '7') throw new Error('alphabet size');
  const afterG = LETTERS[(LETTERS.indexOf('G') + 1) % LETTERS.length];
  if (FACTS.nextAfterG !== afterG) throw new Error('letter after G');
  if (FACTS.majorPattern !== patternString(MAJOR_STEPS)) throw new Error('major pattern');
  if (FACTS.minorPattern !== patternString(MINOR_STEPS)) throw new Error('minor pattern');
  if (FACTS.sharpOrder !== SHARP_ORDER.join(' ')) throw new Error('sharp order');
  if (FACTS.flatOrder !== FLAT_ORDER.join(' ')) throw new Error('flat order');
  if (FACTS.middleC !== label(60)) throw new Error('middle C');
  if (halfStepPlaces('major') !== 'Between 3 and 4, and 7 and 8') throw new Error('major half places');
  if (halfStepPlaces('minor') !== 'Between 2 and 3, and 5 and 6') throw new Error('minor half places');
  const signatures = {
    C: 'No sharps or flats',
    G: 'One sharp: F♯',
    D: 'Two sharps: F♯, C♯',
    A: 'Three sharps: F♯, C♯, G♯',
    F: 'One flat: B♭',
    Bb: 'Two flats: B♭, E♭',
  };
  Object.entries(signatures).forEach(([tonic, summary]) => {
    const got = keySignatureFor(tonic).summary;
    if (got !== summary) throw new Error(`${tonic} signature: ${got}`);
  });
  if (keySignatureFor('A', 'minor').summary !== 'No sharps or flats') throw new Error('A minor signature');
  if (keySignatureFor('E', 'minor').summary !== 'One sharp: F♯') throw new Error('E minor signature');
  if (keySignatureFor('D', 'minor').summary !== 'One flat: B♭') throw new Error('D minor signature');
  if (relativeMinorName('C') !== 'A minor') throw new Error('relative of C');
  if (relativeMinorName('G') !== 'E minor') throw new Error('relative of G');
  if (relativeMinorName('F') !== 'D minor') throw new Error('relative of F');
  if (relativeMinorName('Bb') !== 'G minor') throw new Error('relative of Bb');
  if (scaleNameList('C') !== 'C D E F G A B C') throw new Error('C major names');
  if (scaleNameList('G') !== 'G A B C D E F♯ G') throw new Error('G major names');
  if (scaleNameList('F') !== 'F G A B♭ C D E F') throw new Error('F major names');
  if (scaleNameList('Bb') !== 'B♭ C D E♭ F G A B♭') throw new Error('Bb major names');
  if (scaleNameList('A', 'minor') !== 'A B C D E F G A') throw new Error('A minor names');
  if (triadLabel('C', 'major') !== 'C E G') throw new Error('C major triad');
  if (triadLabel('A', 'minor') !== 'A C E') throw new Error('A minor triad');
  if (triadLabel('C', 'minor') !== 'C E♭ G') throw new Error('C minor triad');
  if (degreeChord('C', 'I').pretty !== 'C major') throw new Error('I in C');
  if (degreeChord('C', 'IV').pretty !== 'F major') throw new Error('IV in C');
  if (degreeChord('C', 'V').pretty !== 'G major') throw new Error('V in C');
  if (degreeChord('C', 'vi').pretty !== 'A minor') throw new Error('vi in C');
  if (intervalBetween(60, 67).name !== 'Perfect 5th') throw new Error('P5');
  if (intervalBetween(60, 64).name !== 'Major 3rd') throw new Error('M3');
  if (intervalBetween(60, 63).name !== 'Minor 3rd') throw new Error('m3');
  if (intervalBetween(60, 72).name !== 'Octave') throw new Error('P8');
  if (stepName(64, 65) !== 'Half step') throw new Error('E-F');
  if (stepName(71, 72) !== 'Half step') throw new Error('B-C');
  if (stepName(60, 62) !== 'Whole step') throw new Error('C-D');
  if (label(61, 'sharp') !== 'C♯4' || label(61, 'flat') !== 'D♭4') throw new Error('enharmonic C#');
  if (label(66, 'flat') !== 'G♭4') throw new Error('enharmonic F#');
  const g = spellScaleFrom('G');
  for (let i = 0; i < MAJOR_STEPS.length; i += 1) {
    if (g[i + 1].midi - g[i].midi !== MAJOR_STEPS[i]) throw new Error('G major steps');
  }
  const letters = new Set(g.slice(0, 7).map((note) => note.letter));
  if (letters.size !== 7) throw new Error('G major letters');
  if (describeStaffPosition('G', 4, 'treble').pos !== 2) throw new Error('treble G');
  if (describeStaffPosition('E', 4, 'treble').pos !== 0) throw new Error('treble E');
  if (describeStaffPosition('C', 4, 'treble').pos !== -2) throw new Error('treble middle C');
  if (describeStaffPosition('B', 4, 'treble').pos !== 4) throw new Error('treble B');
  if (describeStaffPosition('G', 2, 'bass').pos !== 0) throw new Error('bass G');
  if (describeStaffPosition('F', 3, 'bass').pos !== 6) throw new Error('bass F');
  if (describeStaffPosition('A', 3, 'bass').pos !== 8) throw new Error('bass A');
  if (describeStaffPosition('C', 4, 'bass').pos !== 10) throw new Error('bass middle C');
  const maj = spellTriad('C', 'major')[1].midi;
  const min = spellTriad('C', 'minor')[1].midi;
  if (maj - min !== 1) throw new Error('minor triad middle note');
}
