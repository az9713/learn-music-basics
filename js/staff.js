import { describeStaffPosition, keySignatureFor, spellMidi, staffPos } from './theory.js';

const SVG = 'http://www.w3.org/2000/svg';
const STEP = 7;

const TREBLE_SHARPS = [
  ['F', 5], ['C', 5], ['G', 5], ['D', 5], ['A', 4], ['E', 5], ['B', 4],
];
const TREBLE_FLATS = [
  ['B', 4], ['E', 5], ['A', 4], ['D', 5], ['G', 4], ['C', 5], ['F', 4],
];
const BASS_SHARPS = [
  ['F', 3], ['C', 3], ['G', 3], ['D', 3], ['A', 2], ['E', 3], ['B', 2],
];
const BASS_FLATS = [
  ['B', 2], ['E', 3], ['A', 2], ['D', 3], ['G', 2], ['C', 3], ['F', 3],
];

function svgEl(name, attrs = {}) {
  const node = document.createElementNS(SVG, name);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}

function drawSharp(parent, x, y) {
  const g = svgEl('g', { transform: `translate(${x} ${y})`, stroke: 'currentColor', fill: 'none', 'stroke-linecap': 'round' });
  g.append(svgEl('line', { x1: -3, y1: -9, x2: -3, y2: 9, 'stroke-width': 1.15 }));
  g.append(svgEl('line', { x1: 2.2, y1: -9, x2: 2.2, y2: 9, 'stroke-width': 1.15 }));
  g.append(svgEl('line', { x1: -6.2, y1: -1.4, x2: 5.4, y2: -4.6, 'stroke-width': 2.5 }));
  g.append(svgEl('line', { x1: -6.2, y1: 4.4, x2: 5.4, y2: 1.2, 'stroke-width': 2.5 }));
  parent.append(g);
}

function drawFlat(parent, x, y) {
  const g = svgEl('g', { transform: `translate(${x} ${y})`, fill: 'currentColor', stroke: 'currentColor' });
  g.append(svgEl('line', { x1: 0, y1: -13, x2: 0, y2: 7, 'stroke-width': 1.5, 'stroke-linecap': 'round' }));
  g.append(svgEl('path', { d: 'M0 -1.2 C 7.2 -1.2 7.6 7.2 0 7.2 Z' }));
  parent.append(g);
}

function drawHead(parent, x, y, { filled = true, ghost = false, selected = false } = {}) {
  const g = svgEl('g', { class: selected ? 'is-selected' : '' });
  g.append(svgEl('ellipse', {
    cx: x,
    cy: y,
    rx: 8.2,
    ry: 6,
    transform: `rotate(-20 ${x} ${y})`,
    fill: filled ? 'currentColor' : 'none',
    stroke: 'currentColor',
    'stroke-width': filled ? 1 : 1.7,
    opacity: ghost ? 0.38 : 1,
  }));
  parent.append(g);
  return g;
}

function drawStem(parent, x, y, pos) {
  const up = pos < 4;
  const xStem = up ? x + 7.2 : x - 7.2;
  const y2 = up ? y - 34 : y + 34;
  parent.append(svgEl('line', {
    x1: xStem,
    y1: y,
    x2: xStem,
    y2: y2,
    stroke: 'currentColor',
    'stroke-width': 1.4,
    'stroke-linecap': 'round',
  }));
}

function drawLedgers(parent, x, yOf, pos) {
  if (pos <= -2) {
    const lowest = Math.ceil(pos / 2) * 2;
    for (let p = -2; p >= lowest; p -= 2) {
      const y = yOf(p);
      parent.append(svgEl('line', { x1: x - 14, y1: y, x2: x + 14, y2: y, stroke: 'currentColor', 'stroke-width': 1.2 }));
    }
  }
  if (pos >= 10) {
    const highest = Math.floor(pos / 2) * 2;
    for (let p = 10; p <= highest; p += 2) {
      const y = yOf(p);
      parent.append(svgEl('line', { x1: x - 14, y1: y, x2: x + 14, y2: y, stroke: 'currentColor', 'stroke-width': 1.2 }));
    }
  }
}

export function mountStaff(container, options = {}) {
  container.replaceChildren();
  const clef = options.clef === 'bass' ? 'bass' : 'treble';
  const prefer = options.prefer || 'sharp';
  const signature = options.signature || 0;
  const notes = (options.notes || []).map((note) => {
    const spelled = note.letter ? note : spellMidi(note.midi, note.prefer || prefer);
    const pos = staffPos(spelled.letter, spelled.octave, clef);
    return { ...note, ...spelled, pos };
  });
  const sigCount = Math.min(7, Math.abs(signature));
  const positions = notes.map((note) => note.pos);
  const minPos = Math.min(0, ...positions) - (clef === 'treble' ? 3 : 2);
  const maxPos = Math.max(8, ...positions) + (clef === 'treble' ? 4 : 2);
  const topPad = 16;
  const yOf = (pos) => topPad + (maxPos - pos) * STEP;
  const height = yOf(minPos) + 16;
  const clefWidth = 54;
  const sigWidth = sigCount ? sigCount * 16 + 8 : 0;
  const noteStart = 16 + clefWidth + sigWidth;
  const slot = notes.length > 8 ? 40 : 56;
  const width = Math.max(280, noteStart + Math.max(1, notes.length) * slot + 28);

  const interactive = notes.some((note) => note.onPick);
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'staff',
    role: interactive ? 'group' : 'img',
  });
  if (!interactive && options.hideFromAt) svg.setAttribute('aria-hidden', 'true');
  if (interactive) svg.setAttribute('aria-label', options.label || 'Staff');
  else if (!options.hideFromAt && options.label) svg.setAttribute('aria-label', options.label);

  for (let line = 0; line < 5; line += 1) {
    const y = yOf(line * 2);
    svg.append(svgEl('line', {
      x1: 10,
      y1: y,
      x2: width - 12,
      y2: y,
      stroke: 'currentColor',
      'stroke-width': 1.15,
    }));
  }

  const clefText = svgEl('text', {
    x: 12,
    y: yOf(clef === 'bass' ? 6 : 2),
    fill: 'currentColor',
    'font-family': '"Noto Music", serif',
    'font-size': clef === 'bass' ? 58 : 74,
  });
  clefText.setAttribute('dy', clef === 'bass' ? '18' : '24');
  clefText.textContent = clef === 'bass' ? '\u{1D122}' : '\u{1D11E}';
  svg.append(clefText);

  const sigNotes = signature > 0
    ? (clef === 'bass' ? BASS_SHARPS : TREBLE_SHARPS)
    : (clef === 'bass' ? BASS_FLATS : TREBLE_FLATS);
  for (let i = 0; i < sigCount; i += 1) {
    const [letter, octave] = sigNotes[i];
    const x = 16 + clefWidth + i * 16;
    const y = yOf(staffPos(letter, octave, clef));
    if (signature > 0) drawSharp(svg, x, y);
    else drawFlat(svg, x, y);
  }

  notes.forEach((note, index) => {
    const x = noteStart + index * slot + 20;
    const y = yOf(note.pos);
    drawLedgers(svg, x, yOf, note.pos);
    if (note.acc === 1) drawSharp(svg, x - 16, y);
    if (note.acc === -1) drawFlat(svg, x - 14, y);
    const headX = x;
    drawHead(svg, headX, y, {
      filled: note.filled !== false,
      ghost: Boolean(note.ghost && note.midi !== options.selectedMidi),
      selected: note.midi === options.selectedMidi,
    });
    if (note.stem !== false && !note.ghost) drawStem(svg, headX, y, note.pos);
    if (note.onPick) {
      const hit = svgEl('rect', {
        x: headX - 16,
        y: y - 18,
        width: 32,
        height: 36,
        fill: 'transparent',
        class: 'staff-hit',
        tabindex: '0',
        role: 'button',
        'aria-label': note.aria || `Note on ${describeStaffPosition(note.letter, note.octave, clef).phrase}`,
      });
      const fire = (event) => {
        event.preventDefault();
        note.onPick(note);
      };
      hit.addEventListener('click', fire);
      hit.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') fire(event);
      });
      svg.append(hit);
    }
  });

  container.append(svg);

  if (options.description) {
    const desc = document.createElement('p');
    desc.className = options.descriptionVisible ? 'staff-caption' : 'sr';
    desc.dataset.testid = 'staff-desc';
    desc.textContent = options.description;
    container.append(desc);
  }

  return {
    destroy() { container.replaceChildren(); },
  };
}

export function staffDescription(midi, clef, { reveal = false } = {}) {
  const spelled = spellMidi(midi, 'sharp');
  const { phrase } = describeStaffPosition(spelled.letter, spelled.octave, clef);
  const clefName = clef === 'bass' ? 'Bass clef' : 'Treble clef';
  if (reveal) return `${clefName}. ${spelled.letter}${spelled.acc === 1 ? ' sharp' : spelled.acc === -1 ? ' flat' : ''} ${spelled.octave}, ${phrase}.`;
  return `${clefName}, note on ${phrase}.`;
}

export function mountProgressStaff(container, statuses) {
  container.replaceChildren();
  const lineGap = 13;
  const step = lineGap / 2;
  const left = 28;
  const slot = 62;
  const width = left + statuses.length * slot + 18;
  const height = 118;
  const bottom = 78;
  const yOf = (pos) => bottom - pos * step;
  const melody = [0, 1, 2, 3, 4, 5, 4, 3, 2, 3, 5, 6, 4, 2];
  const svg = svgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'progress-staff',
    role: 'img',
    'aria-hidden': 'true',
    focusable: 'false',
  });
  for (let line = 0; line < 5; line += 1) {
    const y = yOf(line * 2);
    svg.append(svgEl('line', { x1: 8, y1: y, x2: width - 10, y2: y, stroke: 'currentColor', 'stroke-width': 1.1, class: 'staff-line' }));
  }
  svg.append(svgEl('line', { x1: 12, y1: yOf(0), x2: 12, y2: yOf(8), stroke: 'currentColor', 'stroke-width': 1.3 }));
  statuses.forEach((status, index) => {
    const x = left + index * slot + slot / 2;
    const pos = melody[index] ?? 2;
    const y = yOf(pos);
    if (index > 0) {
      svg.append(svgEl('line', {
        x1: x - slot / 2,
        y1: yOf(0),
        x2: x - slot / 2,
        y2: yOf(8),
        stroke: 'currentColor',
        'stroke-width': 1,
        opacity: 0.45,
      }));
    }
    const color = status === 'todo' ? 'var(--muted)' : 'var(--copper)';
    const head = svgEl('ellipse', {
      cx: x,
      cy: y,
      rx: 7.2,
      ry: 5.2,
      transform: `rotate(-18 ${x} ${y})`,
      fill: status === 'todo' ? 'none' : color,
      stroke: color,
      'stroke-width': 1.6,
      class: status === 'current' ? 'path-note is-current' : 'path-note',
    });
    svg.append(head);
    const num = svgEl('text', {
      x,
      y: height - 14,
      'text-anchor': 'middle',
      fill: status === 'current' ? 'var(--copper)' : 'currentColor',
      'font-size': 12,
      'font-family': '"Atkinson Hyperlegible", sans-serif',
    });
    num.textContent = String(index + 1);
    svg.append(num);
  });
  const end = width - 12;
  svg.append(svgEl('line', { x1: end - 5, y1: yOf(0), x2: end - 5, y2: yOf(8), stroke: 'currentColor', 'stroke-width': 1.2 }));
  svg.append(svgEl('line', { x1: end, y1: yOf(0), x2: end, y2: yOf(8), stroke: 'currentColor', 'stroke-width': 3.2 }));
  container.append(svg);
}

export function signatureCount(tonic, mode = 'major') {
  return keySignatureFor(tonic, mode).count;
}
