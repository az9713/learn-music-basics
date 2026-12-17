import { el } from './dom.js';
import { mountKeyboard } from './keyboard.js';
import { mountStaff, staffDescription } from './staff.js';
import {
  chordSpellings,
  formatSpelled,
  indefiniteArticle,
  isWhite,
  label,
  MAJOR_STEPS,
  pcOf,
  prettyKey,
  scaleNameList,
  scaleSpellings,
  spellIntervalUpper,
  spellMidi,
  spellScaleFrom,
  triadLabel,
} from './theory.js';

function playSeq(audio, midis, gap = 0.34, duration = 0.42) {
  audio.unlock();
  midis.forEach((midi, index) => {
    audio.play(midi, { when: index * gap, duration, velocity: 0.86 });
  });
}

function later(bag, fn, ms) {
  const id = setTimeout(fn, ms);
  bag.push(id);
  return id;
}

function clearBag(bag) {
  bag.forEach((id) => clearTimeout(id));
  bag.length = 0;
}

function statusNode() {
  return el('p', { class: 'demo-caption', role: 'status', dataset: { testid: 'demo-caption' }, text: '' });
}

function button(labelText, onClick, primary = false) {
  return el('button', {
    type: 'button',
    class: primary ? 'btn btn-primary' : 'btn btn-ghost',
    text: labelText,
    on: { click: onClick },
  });
}

function select(id, labelText, options, onChange) {
  const wrap = el('label', { class: 'field', for: id }, [
    el('span', { text: labelText }),
  ]);
  const control = el('select', { id, on: { change: () => onChange(control.value) } });
  options.forEach((option) => {
    control.append(el('option', { value: option.value, text: option.label }));
  });
  wrap.append(control);
  return { wrap, control };
}

function pairSpelling(midis, prefer, root) {
  const byPc = new Map();
  midis.forEach((midi) => {
    const spelled = spellMidi(midi, prefer);
    byPc.set(pcOf(midi), spelled);
  });
  return { byPc, prefer, rootPc: pcOf(root) };
}

function alphabet(container, api) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  root.append(
    el('p', { text: 'Click a key. Its name shows here. Find every C: each one sits just left of two black keys.' }),
    board,
    status,
  );
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, {
    audio: api.audio,
    startMidi: 48,
    onNoteOn(midi) {
      const name = label(midi, 'sharp');
      if (pcOf(midi) === 0) status.textContent = `${name}. This is a C, just left of the two black keys.`;
      else if (!isWhite(midi)) status.textContent = `${name}. This is a black key. Its letter names arrive with sharps and flats.`;
      else status.textContent = `${name}. White keys use the seven letter names.`;
    },
  });
  return () => keyboard.destroy();
}

function octaves(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  const row = el('div', { class: 'button-row' });
  root.append(el('p', { text: 'C3, C4, and C5 are the same letter in three octaves. Middle C is C4.' }), row, board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  function pulse(midis) {
    clearBag(bag);
    api.audio.unlock();
    midis.forEach((midi, index) => {
      api.audio.play(midi, { when: index * 0.42, duration: 0.55 });
      later(bag, () => keyboard.press(midi, true), index * 420);
      later(bag, () => keyboard.press(midi, false), index * 420 + 340);
    });
    status.textContent = midis.map((midi) => label(midi)).join(' then ');
  }
  row.append(
    button('Play C3', () => pulse([48])),
    button('Play middle C', () => pulse([60]), true),
    button('Play C5', () => pulse([72])),
    button('Play C4 then C5', () => pulse([60, 72])),
  );
  return () => {
    clearBag(bag);
    keyboard.destroy();
  };
}

function steps(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  const row = el('div', { class: 'button-row' });
  root.append(el('p', { text: 'A half step is the next key. A whole step skips one key.' }), row, board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 60, computer: false });
  function pulse(midis, text) {
    clearBag(bag);
    playSeq(api.audio, midis, 0.42, 0.4);
    const spelling = pairSpelling(midis, 'sharp', midis[0]);
    keyboard.setHighlight(spelling, text);
    status.textContent = text;
    midis.forEach((midi, index) => {
      later(bag, () => keyboard.press(midi, true), index * 420);
      later(bag, () => keyboard.press(midi, false), index * 420 + 300);
    });
  }
  row.append(
    button('Half step: E to F', () => pulse([64, 65], 'Half step, E4 to F4.'), true),
    button('Half step: B to C', () => pulse([71, 72], 'Half step, B4 to C5.')),
    button('Whole step: C to D', () => pulse([60, 62], 'Whole step, C4 to D4.')),
    button('Whole step: F to G', () => pulse([65, 67], 'Whole step, F4 to G4.')),
  );
  return () => {
    clearBag(bag);
    keyboard.destroy();
  };
}

function accidentals(container, api) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  root.append(el('p', { text: 'Click any key. Black keys have two names. White keys are naturals.' }), board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, {
    audio: api.audio,
    startMidi: 60,
    onNoteOn(midi) {
      if (isWhite(midi)) {
        const up = midi + 1;
        const down = midi - 1;
        if (!isWhite(up)) {
          status.textContent = `${label(midi)} natural. One half step up is ${label(up, 'sharp')}, also called ${label(up, 'flat')}.`;
        } else {
          status.textContent = `${label(midi)} natural. One half step down is ${label(down, 'sharp')}, also called ${label(down, 'flat')}.`;
        }
      } else {
        status.textContent = `${label(midi, 'sharp')} and ${label(midi, 'flat')} are the same key. That pair is enharmonic.`;
      }
    },
  });
  return () => keyboard.destroy();
}

function staffDemo(container, api, { clef, pitches, lines, spaces, blurb }) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const staffMount = el('div', { class: 'staff-scroll' });
  const row = el('div', { class: 'button-row' });
  root.append(el('p', { text: blurb }), row, staffMount, status);
  container.replaceChildren(root);
  let selected = null;
  function draw() {
    const notes = pitches.map((midi) => {
      const spelled = spellMidi(midi, 'sharp');
      return {
        midi,
        ...spelled,
        ghost: true,
        filled: midi === selected,
        stem: midi === selected,
        aria: staffDescription(midi, clef, { reveal: true }),
        onPick: () => choose(midi),
      };
    });
    mountStaff(staffMount, {
      clef,
      notes,
      selectedMidi: selected,
      hideFromAt: false,
      label: clef === 'bass' ? 'Bass staff' : 'Treble staff',
    });
  }
  function choose(midi) {
    selected = midi;
    api.audio.unlock();
    api.audio.play(midi, { duration: 0.7 });
    status.textContent = staffDescription(midi, clef, { reveal: true });
    draw();
  }
  function run(midis, text) {
    playSeq(api.audio, midis, 0.38, 0.36);
    status.textContent = text;
    selected = midis[0];
    draw();
  }
  row.append(
    button(clef === 'bass' ? 'Play the bass lines' : 'Play the line notes', () => run(lines, 'Line notes, bottom to top.'), true),
    button(clef === 'bass' ? 'Play the bass spaces' : 'Play the space notes', () => run(spaces, 'Space notes, bottom to top.')),
  );
  draw();
  status.textContent = 'Tap a note on the staff.';
  return () => {};
}

function treble(container, api) {
  return staffDemo(container, api, {
    clef: 'treble',
    pitches: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79],
    lines: [64, 67, 71, 74, 77],
    spaces: [65, 69, 72, 76],
    blurb: 'Lines, bottom to top: E G B D F. Spaces: F A C E. Tap a note to hear its name.',
  });
}

function bass(container, api) {
  return staffDemo(container, api, {
    clef: 'bass',
    pitches: [43, 45, 47, 48, 50, 52, 53, 55, 57, 59, 60],
    lines: [43, 47, 50, 53, 57],
    spaces: [45, 48, 52, 55],
    blurb: 'Lines, bottom to top: G B D F A. Spaces: A C E G. Middle C is the ledger line above.',
  });
}

function reading(container, api) {
  const deck = [
    { clef: 'treble', midi: 64 },
    { clef: 'treble', midi: 67 },
    { clef: 'treble', midi: 71 },
    { clef: 'treble', midi: 72 },
    { clef: 'treble', midi: 76 },
    { clef: 'bass', midi: 43 },
    { clef: 'bass', midi: 47 },
    { clef: 'bass', midi: 50 },
    { clef: 'bass', midi: 53 },
    { clef: 'bass', midi: 57 },
    { clef: 'bass', midi: 60 },
  ];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const staffMount = el('div', { class: 'staff-scroll' });
  const choices = el('div', { class: 'choice-list', role: 'group', 'aria-label': 'Note names' });
  const status = statusNode();
  const next = button('New note', () => deal(), true);
  root.append(
    el('p', { text: 'Name the note, then check. Hearing it is allowed after you answer.' }),
    staffMount,
    choices,
    status,
    el('div', { class: 'button-row' }, [next]),
  );
  container.replaceChildren(root);
  let card = null;
  let locked = false;
  function deal() {
    locked = false;
    const pool = deck.filter((item) => item !== card);
    card = pool[Math.floor(Math.random() * pool.length)];
    const same = deck.filter((item) => item.clef === card.clef && item.midi !== card.midi);
    const distractors = [];
    while (distractors.length < 3 && same.length) {
      const pick = same.splice(Math.floor(Math.random() * same.length), 1)[0];
      distractors.push(label(pick.midi));
    }
    const options = [label(card.midi), ...distractors].sort(() => Math.random() - 0.5);
    mountStaff(staffMount, {
      clef: card.clef,
      notes: [{ midi: card.midi, ...spellMidi(card.midi, 'sharp'), stem: true }],
      hideFromAt: true,
      description: staffDescription(card.midi, card.clef, { reveal: false }),
    });
    choices.replaceChildren();
    options.forEach((name) => {
      choices.append(el('button', {
        type: 'button',
        class: 'choice',
        text: name,
        on: { click: () => answer(name) },
      }));
    });
    status.textContent = '';
  }
  function answer(name) {
    if (locked || !card) return;
    locked = true;
    const correct = label(card.midi);
    api.audio.unlock();
    api.audio.play(card.midi, { duration: 0.7 });
    choices.querySelectorAll('button').forEach((node) => {
      if (node.textContent === correct) node.classList.add('is-correct');
      else if (node.textContent === name) node.classList.add('is-wrong');
    });
    status.textContent = name === correct
      ? `Yes. ${staffDescription(card.midi, card.clef, { reveal: true })}`
      : `Not yet. It is ${correct}. ${staffDescription(card.midi, card.clef, { reveal: true })}`;
  }
  deal();
  return () => {};
}

function rhythm(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const beats = el('div', { class: 'beat-row', 'aria-hidden': 'true' });
  const status = statusNode();
  const row = el('div', { class: 'button-row' });
  for (let i = 0; i < 4; i += 1) beats.append(el('div', { class: 'beat-cell', text: String(i + 1) }));
  root.append(el('p', { text: 'Each flash is one beat. The tone holds for the length of the note.' }), beats, row, status);
  container.replaceChildren(root);
  const cells = [...beats.children];
  function playValue(name, count) {
    clearBag(bag);
    api.audio.unlock();
    const beat = 0.52;
    if (count > 0) api.audio.play(67, { duration: Math.max(0.16, count * beat * 0.92) });
    const flashes = Math.max(1, Math.round(count));
    cells.forEach((cell) => cell.classList.remove('is-on'));
    for (let i = 0; i < 4; i += 1) {
      later(bag, () => {
        cells.forEach((cell, index) => cell.classList.toggle('is-on', index === i && i < flashes));
      }, i * beat * 1000);
    }
    later(bag, () => cells.forEach((cell) => cell.classList.remove('is-on')), 4 * beat * 1000);
    status.textContent = count === 0 ? 'Quarter rest. One beat of silence.' : `${name}. ${count} beat${count === 1 ? '' : 's'}.`;
  }
  row.append(
    button('Whole note', () => playValue('Whole note', 4)),
    button('Half note', () => playValue('Half note', 2)),
    button('Quarter note', () => playValue('Quarter note', 1), true),
    button('Eighth note', () => playValue('Eighth note', 0.5)),
    button('Quarter rest', () => playValue('Quarter rest', 0)),
  );
  return () => clearBag(bag);
}

function meter(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const beats = el('div', { class: 'beat-row', 'aria-hidden': 'true' });
  const count = el('p', { class: 'count-readout', dataset: { testid: 'count-in' }, text: 'Ready' });
  const status = statusNode();
  let current = 4;
  function draw() {
    beats.replaceChildren();
    for (let i = 0; i < current; i += 1) beats.append(el('div', { class: 'beat-cell', text: String(i + 1) }));
  }
  const { wrap, control } = select('meter-select', 'Time signature', [
    { value: '4', label: '4/4' },
    { value: '3', label: '3/4' },
    { value: '2', label: '2/4' },
  ], (value) => {
    current = Number(value);
    draw();
  });
  const play = button('Play the count', () => {
    clearBag(bag);
    api.audio.unlock();
    const cells = [...beats.children];
    for (let i = 0; i < current; i += 1) {
      later(bag, () => {
        api.audio.play(i === 0 ? 67 : 64, { duration: 0.18, velocity: i === 0 ? 0.95 : 0.7 });
        cells.forEach((cell, index) => cell.classList.toggle('is-on', index === i));
        count.textContent = String(i + 1);
      }, i * 560);
    }
    later(bag, () => {
      cells.forEach((cell) => cell.classList.remove('is-on'));
      status.textContent = `${current}/4. The top number is ${current}. The quarter note gets the beat.`;
    }, current * 560);
  }, true);
  draw();
  root.append(el('p', { text: 'Beat 1 is higher. Count out loud with the numbers.' }), wrap, beats, count, el('div', { class: 'button-row' }, [play]), status);
  container.replaceChildren(root);
  return () => clearBag(bag);
}

function scale(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  let tonic = 'C';
  const { wrap } = select('scale-tonic', 'Start note', [
    { value: 'C', label: 'C' },
    { value: 'G', label: 'G' },
    { value: 'D', label: 'D' },
    { value: 'F', label: 'F' },
  ], (value) => {
    tonic = value;
    show();
  });
  root.append(el('p', { text: 'Major scales use W W H W W W H. The highlighted keys are the scale. Home is marked.' }), wrap, el('div', { class: 'button-row' }, [
    button('Play the scale', () => play(), true),
    button('Walk the steps', () => walk()),
  ]), board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  function notes() {
    return spellScaleFrom(tonic, 'major', 4);
  }
  function show() {
    const spelling = scaleSpellings(tonic, 'major');
    keyboard.setHighlight(spelling, prettyKey(tonic, 'major'));
    status.textContent = `${prettyKey(tonic, 'major')}: ${scaleNameList(tonic, 'major')}.`;
  }
  function play() {
    clearBag(bag);
    playSeq(api.audio, notes().map((note) => note.midi), 0.3, 0.42);
    show();
  }
  function walk() {
    clearBag(bag);
    api.audio.unlock();
    const scaleNotes = notes();
    scaleNotes.forEach((note, index) => {
      later(bag, () => {
        api.audio.play(note.midi, { duration: 0.34 });
        keyboard.press(note.midi, true);
        const step = index === 0 ? 'Tonic' : (MAJOR_STEPS[index - 1] === 1 ? 'Half step' : 'Whole step');
        status.textContent = `${formatSpelled(note.letter, note.acc, note.octave)}. ${step}.`;
        later(bag, () => keyboard.press(note.midi, false), 260);
      }, index * 420);
    });
    show();
  }
  show();
  return () => {
    clearBag(bag);
    keyboard.destroy();
  };
}

function keysig(container, api) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const staffMount = el('div', { class: 'staff-scroll' });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  let tonic = 'C';
  const { wrap } = select('key-tonic', 'Major key', [
    { value: 'C', label: 'C major' },
    { value: 'G', label: 'G major' },
    { value: 'D', label: 'D major' },
    { value: 'F', label: 'F major' },
    { value: 'Bb', label: 'B-flat major' },
  ], (value) => {
    tonic = value;
    show();
  });
  root.append(
    el('p', { text: 'The signature sits after the clef. Highlighted keys are the scale. Altered notes are the sharps or flats in the signature.' }),
    wrap,
    staffMount,
    el('div', { class: 'button-row' }, [button('Play the scale', () => {
      playSeq(api.audio, spellScaleFrom(tonic, 'major', 4).map((note) => note.midi), 0.28, 0.4);
    }, true)]),
    board,
    status,
  );
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  function show() {
    const spelling = scaleSpellings(tonic, 'major');
    const sig = spelling.notes.filter((note) => note.acc !== 0);
    const count = sig.length === 0 ? 0 : (sig[0].acc < 0 ? -sig.length : sig.length);
    keyboard.setHighlight(spelling, prettyKey(tonic, 'major'));
    const tonicNote = spellScaleFrom(tonic, 'major', 4)[0];
    mountStaff(staffMount, {
      clef: 'treble',
      signature: count,
      prefer: spelling.prefer,
      notes: [{ ...tonicNote, midi: tonicNote.midi, stem: false, filled: false }],
      description: `${prettyKey(tonic, 'major')}. ${scaleNameList(tonic, 'major')}.`,
      descriptionVisible: false,
      label: `${prettyKey(tonic, 'major')} on the treble staff`,
    });
    status.textContent = `${prettyKey(tonic, 'major')}: ${scaleNameList(tonic, 'major')}.`;
  }
  show();
  return () => keyboard.destroy();
}

function intervals(container, api) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  let from = 60;
  let semi = 7;
  const names = [
    [2, 'Major 2nd'],
    [3, 'Minor 3rd'],
    [4, 'Major 3rd'],
    [5, 'Perfect 4th'],
    [7, 'Perfect 5th'],
    [12, 'Octave'],
  ];
  const start = select('interval-start', 'Lower note', [
    { value: '60', label: 'C4' },
    { value: '62', label: 'D4' },
    { value: '64', label: 'E4' },
    { value: '65', label: 'F4' },
    { value: '67', label: 'G4' },
  ], (value) => { from = Number(value); paint(); });
  const kind = select('interval-kind', 'Interval', names.map(([value, labelText]) => ({ value: String(value), label: labelText })), (value) => {
    semi = Number(value);
    paint();
  });
  kind.control.value = '7';
  root.append(el('p', { text: 'Hear the two notes one after another, then together. Both keys light up.' }), start.wrap, kind.wrap, el('div', { class: 'button-row' }, [
    button('One after another', () => play(false), true),
    button('Together', () => play(true)),
  ]), board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  function paint() {
    const upper = spellIntervalUpper(from, semi);
    const lower = spellMidi(from, 'sharp');
    const name = names.find(([value]) => value === semi)?.[1] || '';
    keyboard.setHighlight({
      byPc: new Map([
        [pcOf(from), lower],
        [pcOf(upper.midi), upper],
      ]),
      prefer: upper.acc < 0 ? 'flat' : 'sharp',
      rootPc: pcOf(from),
    }, name);
    const upperName = formatSpelled(upper.letter, upper.acc, upper.octave);
    const pretty = name.toLowerCase();
    status.textContent = `${label(from)} up to ${upperName} is ${indefiniteArticle(pretty)} ${pretty}. ${semi} half steps.`;
  }
  function play(together) {
    api.audio.unlock();
    const to = from + semi;
    if (together) {
      api.audio.play(from, { duration: 1.1 });
      api.audio.play(to, { duration: 1.1 });
    } else playSeq(api.audio, [from, to], 0.55, 0.6);
    paint();
  }
  paint();
  return () => keyboard.destroy();
}

function triads(container, api) {
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  let tonic = 'C';
  let quality = 'major';
  const tonicSelect = select('triad-root', 'Root', ['C', 'D', 'E', 'F', 'G', 'A'].map((name) => ({ value: name, label: name })), (value) => {
    tonic = value;
    paint();
  });
  const qualitySelect = select('triad-quality', 'Quality', [
    { value: 'major', label: 'Major' },
    { value: 'minor', label: 'Minor' },
  ], (value) => {
    quality = value;
    paint();
  });
  function midis() {
    return chordSpellings(tonic, quality).notes.map((note) => note.midi);
  }
  function paint() {
    const spelling = chordSpellings(tonic, quality);
    keyboard.setHighlight(spelling, `${tonic} ${quality}`);
    status.textContent = `${quality === 'major' ? 'Major' : 'Minor'} triad: ${triadLabel(tonic, quality)}.`;
  }
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  root.append(el('p', { text: 'A major triad sounds brighter. Minor lowers the middle note by a half step.' }), tonicSelect.wrap, qualitySelect.wrap, el('div', { class: 'button-row' }, [
    button('Play together', () => {
      api.audio.unlock();
      midis().forEach((midi) => api.audio.play(midi, { duration: 1.2 }));
      paint();
    }, true),
    button('Play one by one', () => playSeq(api.audio, midis(), 0.34, 0.4)),
    button('Major, then minor', () => {
      const major = chordSpellings(tonic, 'major').notes.map((note) => note.midi);
      const minor = chordSpellings(tonic, 'minor').notes.map((note) => note.midi);
      api.audio.unlock();
      major.forEach((midi) => api.audio.play(midi, { duration: 0.7 }));
      minor.forEach((midi) => api.audio.play(midi, { when: 0.85, duration: 0.9 }));
      status.textContent = `${triadLabel(tonic, 'major')} then ${triadLabel(tonic, 'minor')}.`;
    }),
  ]), board, status);
  container.replaceChildren(root);
  paint();
  return () => keyboard.destroy();
}

function progressions(container, api) {
  const bag = [];
  const root = el('div', { class: 'demo', dataset: { testid: 'demo' } });
  const status = statusNode();
  const board = el('div', { class: 'demo-board' });
  root.append(el('p', { text: 'Listen to the chords in order. The keys change with the chord that is sounding.' }), el('div', { class: 'button-row' }, [
    button('I–IV–V–I in C', () => play([
      ['C', 'major', 'I'],
      ['F', 'major', 'IV'],
      ['G', 'major', 'V'],
      ['C', 'major', 'I'],
    ]), true),
    button('I–V–vi–IV in C', () => play([
      ['C', 'major', 'I'],
      ['G', 'major', 'V'],
      ['A', 'minor', 'vi'],
      ['F', 'major', 'IV'],
    ])),
    button('A natural minor scale', () => {
      clearBag(bag);
      const notes = spellScaleFrom('A', 'minor', 4);
      keyboard.setHighlight(scaleSpellings('A', 'minor'), 'A minor');
      playSeq(api.audio, notes.map((note) => note.midi), 0.28, 0.4);
      status.textContent = `A minor: ${scaleNameList('A', 'minor')}.`;
    }),
  ]), board, status);
  container.replaceChildren(root);
  const keyboard = mountKeyboard(board, { audio: api.audio, startMidi: 48, computer: false });
  function play(chords) {
    clearBag(bag);
    api.audio.unlock();
    chords.forEach(([tonic, quality, numeral], index) => {
      later(bag, () => {
        const spelling = chordSpellings(tonic, quality);
        keyboard.setHighlight(spelling, `${numeral} ${tonic} ${quality}`);
        spelling.notes.forEach((note) => api.audio.play(note.midi, { duration: 0.72 }));
        status.textContent = `${numeral}: ${triadLabel(tonic, quality)}.`;
      }, index * 780);
    });
  }
  return () => {
    clearBag(bag);
    keyboard.destroy();
  };
}

const registry = {
  alphabet,
  octaves,
  steps,
  accidentals,
  treble,
  bass,
  reading,
  rhythm,
  meter,
  scale,
  keysig,
  intervals,
  triads,
  progressions,
};

export const demoNames = Object.keys(registry);

export function mountDemo(name, container, api) {
  const fn = registry[name];
  if (!fn) {
    container.textContent = 'This lesson has no demo yet.';
    return () => {};
  }
  return fn(container, api) || (() => {});
}
