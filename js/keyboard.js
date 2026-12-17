import { isWhite, label, labelMidi, pcOf } from './theory.js';

const WHITE_CHARS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'", 'z', 'x', 'c', 'v'];
const BLACK_CHARS = ['w', 'e', 't', 'y', 'u', 'o', 'p', '3', '5', '6'];

function typingTarget(target) {
  if (!target || target === document.body || target === document.documentElement) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest && target.closest('button, a, input, textarea, select, summary, [role="radio"]'));
}

function rangeNotes(start, end) {
  const notes = [];
  for (let midi = start; midi <= end; midi += 1) notes.push(midi);
  return notes;
}

export function mountKeyboard(container, options = {}) {
  const audio = options.audio || null;
  const onNoteOn = options.onNoteOn || (() => {});
  const onNoteOff = options.onNoteOff || (() => {});
  let start = options.startMidi ?? 48;
  let enabled = options.enabled ? new Set(options.enabled) : null;
  let spelling = null;
  let highlightName = '';
  const holds = new Map();
  const keys = new Map();
  let charToMidi = new Map();
  let computer = options.computer !== false;

  const scroll = document.createElement('div');
  scroll.className = 'piano-scroll';
  const lane = document.createElement('div');
  lane.className = 'piano-lane';
  lane.textContent = 'Slide this strip if a key sits off screen.';
  const piano = document.createElement('div');
  piano.className = 'piano';
  piano.tabIndex = -1;
  scroll.append(lane, piano);
  container.replaceChildren(scroll);

  function endMidi() {
    return start + 24;
  }

  function isEnabled(midi) {
    return !enabled || enabled.has(midi);
  }

  function noteName(midi) {
    return spelling ? labelMidi(midi, spelling) : label(midi, 'sharp');
  }

  function visibleLabel(midi, computerKey) {
    const note = noteName(midi);
    const letter = computerKey ? computerKey.toUpperCase() : '';
    if (!letter) return note;
    return isWhite(midi) ? `${letter} ${note}` : `${note} ${letter}`;
  }

  function ariaFor(midi, computerKey) {
    const bits = [visibleLabel(midi, computerKey)];
    if (spelling && spelling.byPc && spelling.byPc.has(pcOf(midi))) {
      bits.push(highlightName ? `in ${highlightName}` : 'highlighted');
      if (spelling.rootPc === pcOf(midi)) bits.push('home note');
    }
    return bits.join(', ');
  }

  function setActive(midi, on) {
    const key = keys.get(midi);
    if (!key) return;
    key.classList.toggle('is-active', on);
    key.dataset.active = on ? 'true' : 'false';
    key.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function noteOn(midi, source) {
    if (!isEnabled(midi)) return;
    if (audio) audio.unlock();
    let slot = holds.get(midi);
    if (!slot) {
      const voice = audio ? audio.play(midi, { hold: true, duration: 6, velocity: 0.9 }) : { stop() {} };
      slot = { voice, sources: new Set() };
      holds.set(midi, slot);
      setActive(midi, true);
      onNoteOn(midi);
    }
    slot.sources.add(source);
  }

  function noteOff(midi, source) {
    const slot = holds.get(midi);
    if (!slot || !slot.sources.has(source)) return;
    slot.sources.delete(source);
    if (slot.sources.size === 0) {
      slot.voice.stop();
      holds.delete(midi);
      setActive(midi, false);
      onNoteOff(midi);
    }
  }

  function releaseAll() {
    [...holds.entries()].forEach(([midi, slot]) => {
      slot.voice.stop();
      holds.delete(midi);
      setActive(midi, false);
    });
  }

  function render() {
    releaseAll();
    keys.clear();
    charToMidi = new Map();
    const midis = rangeNotes(start, endMidi());
    const whites = midis.filter((midi) => isWhite(midi));
    const blacks = midis.filter((midi) => !isWhite(midi));
    piano.replaceChildren();
    piano.setAttribute('role', 'group');
    piano.setAttribute('aria-label', `Piano from ${noteName(start)} to ${noteName(endMidi())}`);

    const whiteRow = document.createElement('div');
    whiteRow.className = 'piano-whites';
    piano.append(whiteRow);

    whites.forEach((midi, index) => {
      const computerKey = WHITE_CHARS[index] || '';
      if (computerKey) charToMidi.set(computerKey, midi);
      whiteRow.append(makeKey(midi, 'white', computerKey));
    });

    blacks.forEach((midi, index) => {
      const computerKey = BLACK_CHARS[index] || '';
      if (computerKey) charToMidi.set(computerKey, midi);
      const leftWhite = (() => {
        let probe = midi - 1;
        while (!isWhite(probe)) probe -= 1;
        return whites.indexOf(probe);
      })();
      const width = (0.78 / whites.length) * 100;
      const left = ((leftWhite + 1) / whites.length) * 100 - width / 2;
      const key = makeKey(midi, 'black', computerKey);
      key.style.left = `${left}%`;
      key.style.width = `${width}%`;
      piano.append(key);
    });
    paintHighlight();
  }

  function makeKey(midi, kind, computerKey) {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = `key ${kind}`;
    key.dataset.testid = 'piano-key';
    key.dataset.midi = String(midi);
    key.dataset.active = 'false';
    key.setAttribute('aria-pressed', 'false');
    const name = document.createElement('span');
    name.className = 'key-name';
    const kbd = document.createElement('kbd');
    kbd.textContent = computerKey ? computerKey.toUpperCase() : '';
    if (!computerKey) kbd.hidden = true;
    const gap = document.createTextNode(computerKey ? ' ' : '');
    if (kind === 'white') key.append(kbd, gap, name);
    else key.append(name, gap, kbd);
    key.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      try { key.setPointerCapture(event.pointerId); } catch { /* pointer capture is optional */ }
      noteOn(midi, `ptr-${event.pointerId}`);
    });
    const end = (event) => noteOff(midi, `ptr-${event.pointerId}`);
    key.addEventListener('pointerup', end);
    key.addEventListener('pointercancel', end);
    key.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      noteOn(midi, 'button');
    });
    key.addEventListener('keyup', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      noteOff(midi, 'button');
    });
    keys.set(midi, key);
    return key;
  }

  function paintHighlight() {
    keys.forEach((key, midi) => {
      const on = Boolean(spelling && spelling.byPc && spelling.byPc.has(pcOf(midi)));
      const root = Boolean(on && spelling.rootPc === pcOf(midi));
      const allowed = isEnabled(midi);
      key.classList.toggle('is-highlighted', on);
      key.classList.toggle('is-root', root);
      key.classList.toggle('is-disabled', !allowed);
      key.disabled = !allowed;
      key.setAttribute('aria-disabled', allowed ? 'false' : 'true');
      if (on) key.dataset.highlighted = 'true';
      else delete key.dataset.highlighted;
      if (root) key.dataset.root = 'true';
      else delete key.dataset.root;
      const computerKey = [...charToMidi.entries()].find(([, value]) => value === midi)?.[0] || '';
      const nameEl = key.querySelector('.key-name');
      if (nameEl) nameEl.textContent = noteName(midi);
      key.setAttribute('aria-label', ariaFor(midi, computerKey));
    });
  }

  function onKeyDown(event) {
    if (!computer || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (typingTarget(event.target)) return;
    const midi = charToMidi.get(String(event.key).toLowerCase());
    if (midi == null) return;
    event.preventDefault();
    noteOn(midi, `key-${event.key}`);
  }

  function onKeyUp(event) {
    if (!computer) return;
    const midi = charToMidi.get(String(event.key).toLowerCase());
    if (midi == null) return;
    noteOff(midi, `key-${event.key}`);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', releaseAll);
  render();

  return {
    element: scroll,
    destroy() {
      releaseAll();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      container.replaceChildren();
    },
    setStart(midi) {
      start = midi;
      render();
    },
    getStart() { return start; },
    endMidi,
    setEnabled(next) {
      enabled = next ? new Set(next) : null;
      paintHighlight();
    },
    setHighlight(nextSpelling, name = '') {
      spelling = nextSpelling;
      highlightName = name || '';
      paintHighlight();
    },
    press(midi, on) {
      if (on) noteOn(midi, 'api');
      else noteOff(midi, 'api');
    },
    labelFor(midi) { return noteName(midi); },
  };
}

export function formatRange(startMidi, labelFor) {
  const end = startMidi + 24;
  const left = labelFor ? labelFor(startMidi) : label(startMidi);
  const right = labelFor ? labelFor(end) : label(end);
  return `${left}–${right}`;
}
