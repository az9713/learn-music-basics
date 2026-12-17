import { createAudio } from './audio.js';
import { BEAT_SECONDS } from './challenges.js';
import { p } from './dom.js';
import { el } from './dom.js';
import { mountDemo } from './demos.js';
import { renderEarExercise, renderEarHub } from './ear.js';
import { mountKeyboard, formatRange } from './keyboard.js';
import { lessonById, lessons } from './lessons.js';
import { mountQuiz } from './quiz.js';
import { mountProgressStaff } from './staff.js';
import {
  loadProgress,
  recordLesson,
  resetProgress,
  saveProgress,
} from './storage.js';
import { chordSpellings, prettyKey, scaleSpellings } from './theory.js';

const EAR_KINDS = ['notes', 'intervals', 'chords', 'rhythm'];

const HIGHLIGHTS = [
  ['', 'No highlight'],
  ['scale:C:major', 'C major scale'],
  ['scale:G:major', 'G major scale'],
  ['scale:D:major', 'D major scale'],
  ['scale:F:major', 'F major scale'],
  ['scale:Bb:major', 'B♭ major scale'],
  ['scale:A:minor', 'A minor scale'],
  ['scale:E:minor', 'E minor scale'],
  ['scale:D:minor', 'D minor scale'],
  ['chord:C:major', 'C major chord'],
  ['chord:A:minor', 'A minor chord'],
  ['chord:G:major', 'G major chord'],
  ['chord:F:major', 'F major chord'],
];

function boot() {
  const audio = createAudio();
  const progress = loadProgress();
  const main = document.getElementById('main');
  const debug = {
    challenge: null,
    rhythm: null,
    setChallenge(value) { this.challenge = value; },
    setRhythm(value) { this.rhythm = value; },
  };
  let cleanup = () => {};
  let firstPaint = true;
  let confirmReset = false;

  window.nightstaff = {
    getChallenge: () => debug.challenge,
    setClock: (fn) => audio.setClock(fn),
    beginRhythmAnswer: () => { if (debug.rhythm) debug.rhythm.begin(); },
    rhythmStart: () => (debug.rhythm ? debug.rhythm.start() : 0),
    beatSeconds: () => BEAT_SECONDS,
    audio,
  };

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    progress.theme = next;
    saveProgress(progress);
    const button = document.getElementById('theme-btn');
    const light = next === 'light';
    button.textContent = light ? 'Dark theme' : 'Light theme';
    button.setAttribute('aria-pressed', light ? 'true' : 'false');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#eef2f4' : '#1a2332');
  }

  function updateSound(state) {
    const button = document.getElementById('sound-btn');
    if (!button) return;
    if (state === 'unsupported') {
      button.textContent = 'Sound unavailable';
      button.disabled = true;
    } else if (state === 'running') {
      button.textContent = 'Sound on';
      button.disabled = false;
    } else {
      button.textContent = 'Turn sound on';
      button.disabled = false;
    }
  }

  document.getElementById('sound-btn').addEventListener('click', () => {
    audio.unlock().then((ok) => {
      if (ok) audio.play(60, { duration: 0.35, velocity: 0.35 });
      updateSound(audio.state());
    });
  });
  document.getElementById('theme-btn').addEventListener('click', () => {
    applyTheme(progress.theme === 'light' ? 'dark' : 'light');
  });
  document.querySelector('[data-skip-link]').addEventListener('click', (event) => {
    event.preventDefault();
    main.focus();
  });
  audio.subscribe(updateSound);
  applyTheme(progress.theme);
  updateSound(audio.state());

  function parseRoute() {
    const hash = location.hash || '#/';
    if (hash !== '#' && hash !== '#/' && !hash.startsWith('#/')) return { name: 'ignore' };
    const raw = hash.replace(/^#/, '');
    const path = raw.startsWith('/') ? raw : `/${raw}`;
    const parts = path.split('/').filter(Boolean);
    if (parts.length === 0) return { name: 'home' };
    if (parts[0] === 'lesson') {
      if (parts.length === 2 && /^(?:[1-9]|1[0-4])$/.test(parts[1])) {
        return { name: 'lesson', id: Number(parts[1]) };
      }
      return { name: 'missing' };
    }
    if (parts[0] === 'ear' && parts.length === 1) return { name: 'ear' };
    if (parts[0] === 'ear' && parts.length === 2 && EAR_KINDS.includes(parts[1])) {
      return { name: 'ear-ex', kind: parts[1] };
    }
    if (parts[0] === 'keyboard' && parts.length === 1) return { name: 'keyboard' };
    return { name: 'missing' };
  }

  function markNav(route) {
    const current = route.name === 'keyboard' ? 'keyboard'
      : route.name === 'ear' || route.name === 'ear-ex' ? 'ear'
        : route.name === 'home' || route.name === 'lesson' ? 'path'
          : '';
    document.querySelectorAll('[data-nav]').forEach((link) => {
      if (link.dataset.nav === current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function focusTitle() {
    if (firstPaint) {
      firstPaint = false;
      return;
    }
    const title = main.querySelector('h1');
    if (title) title.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function renderHome() {
    const done = lessons.filter((lesson) => progress.lessons[String(lesson.id)]?.completed).length;
    const current = lessons.find((lesson) => !progress.lessons[String(lesson.id)]?.completed) || null;
    const statuses = lessons.map((lesson) => {
      if (progress.lessons[String(lesson.id)]?.completed) return 'done';
      if (current && lesson.id === current.id) return 'current';
      return 'todo';
    });
    const staff = el('div', { class: 'path-scroll', dataset: { testid: 'path-staff' } });
    const list = el('ol', { class: 'lesson-list' });
    lessons.forEach((lesson) => {
      const row = progress.lessons[String(lesson.id)];
      const status = !row || !row.attempts
        ? 'Not started'
        : row.completed
          ? `Finished · best ${row.best}%`
          : `Tried · best ${row.best}%`;
      list.append(el('li', {}, [
        el('a', {
          class: `lesson-row${current && current.id === lesson.id ? ' is-current' : ''}${row?.completed ? ' is-done' : ''}`,
          href: `#/lesson/${lesson.id}`,
        }, [
          el('span', { class: 'lesson-index', text: String(lesson.id) }),
          el('span', { class: 'lesson-copy' }, [
            el('span', { class: 'lesson-title', text: lesson.title }),
            el('span', { class: 'meta', text: lesson.blurb }),
          ]),
          el('span', { class: 'lesson-status', dataset: { testid: `lesson-status-${lesson.id}` }, text: status }),
        ]),
      ]));
    });
    const continueHref = current ? `#/lesson/${current.id}` : '#/ear';
    const continueText = current ? `Continue: ${current.title}` : 'Review ear training';
    const resetBox = el('div', { class: 'reset-box' });
    if (!confirmReset) {
      resetBox.append(el('button', {
        type: 'button',
        class: 'btn btn-ghost',
        text: 'Reset progress',
        dataset: { testid: 'reset-progress' },
        on: { click: () => { confirmReset = true; render(); } },
      }));
    } else {
      resetBox.append(
        el('p', { text: 'Erase saved lessons and scores on this browser?' }),
        el('div', { class: 'button-row' }, [
          el('button', {
            type: 'button',
            class: 'btn btn-primary',
            text: 'Erase progress',
            dataset: { testid: 'reset-confirm' },
            on: { click: () => { resetProgress(progress); confirmReset = false; render(); } },
          }),
          el('button', {
            type: 'button',
            class: 'btn btn-ghost',
            text: 'Cancel',
            on: { click: () => { confirmReset = false; render(); } },
          }),
        ]),
      );
    }
    main.append(
      el('p', { class: 'eyebrow', text: 'Beginner course' }),
      el('h1', { id: 'page-title', tabindex: '-1', text: 'Your path' }),
      el('p', { class: 'lede', text: 'Fourteen short lessons, then your ear, then a keyboard you can play. Every term is explained the first time it appears.' }),
      staff,
      el('p', { class: 'sr', text: 'The staff drawing marks finished lessons with filled notes. The list below is the course path.' }),
      el('div', { class: 'progress-line' }, [
        el('p', { dataset: { testid: 'progress-count' }, text: `${done} of 14 lessons finished` }),
        el('div', {
          class: 'meter',
          role: 'progressbar',
          'aria-valuemin': '0',
          'aria-valuemax': '14',
          'aria-valuenow': String(done),
          'aria-label': 'Lessons finished',
        }, [
          el('span', { class: 'meter-fill', style: `width:${(done / 14) * 100}%` }),
        ]),
      ]),
      el('div', { class: 'button-row' }, [
        el('a', { class: 'btn btn-primary', href: continueHref, dataset: { testid: 'continue' }, text: continueText }),
      ]),
      list,
      el('h2', { text: 'Practice' }),
      el('div', { class: 'practice-grid' }, [
        el('a', { class: 'practice-card', href: '#/ear' }, [
          el('h3', { text: 'Ear training' }),
          el('p', { text: 'Name notes, intervals, and chords, and tap a rhythm back.' }),
        ]),
        el('a', { class: 'practice-card', href: '#/keyboard' }, [
          el('h3', { text: 'Keyboard' }),
          el('p', { text: 'Play two octaves. Highlight a scale or a chord while you play.' }),
        ]),
      ]),
      resetBox,
    );
    mountProgressStaff(staff, statuses);
    document.title = 'Nightstaff';
    return () => {};
  }

  function renderLesson(id) {
    const lesson = lessonById(id);
    const prev = lessonById(id - 1);
    const next = lessonById(id + 1);
    const demoHost = el('div', { class: 'demo', dataset: { testid: 'demo' } });
    const quizHost = el('div', { dataset: { testid: 'quiz-mount' } });
    const jump = el('nav', { class: 'lesson-nav', 'aria-label': 'Lesson order' });
    jump.append(prev
      ? el('a', { href: `#/lesson/${prev.id}`, text: `Previous: ${prev.title}` })
      : el('a', { href: '#/', text: 'Back to the path' }));
    jump.append(next
      ? el('a', { href: `#/lesson/${next.id}`, text: `Next: ${next.title}` })
      : el('a', { href: '#/ear', text: 'Practice your ear' }));
    main.append(
      el('p', { class: 'crumb' }, [el('a', { href: '#/', text: 'Path' })]),
      el('p', { class: 'eyebrow', text: `Lesson ${lesson.id} of 14` }),
      el('h1', { id: 'page-title', tabindex: '-1', text: lesson.title }),
      el('p', { class: 'meta', text: `About ${lesson.minutes} minutes` }),
    );
    lesson.paragraphs.forEach((parts) => main.append(p(parts)));
    main.append(
      el('h2', { text: 'Try it' }),
      demoHost,
      quizHost,
      jump,
    );
    const stopDemo = mountDemo(lesson.demo, demoHost, { audio });
    const stopQuiz = mountQuiz(quizHost, lesson, (result) => recordLesson(progress, lesson.id, result.percent));
    document.title = `${lesson.title} · Nightstaff`;
    return () => {
      stopDemo();
      stopQuiz();
    };
  }

  function renderKeyboard() {
    const last = el('p', { class: 'count-readout', dataset: { testid: 'last-note' }, text: 'Play a key.' });
    const range = el('p', { class: 'meta', dataset: { testid: 'range-label' } });
    const summary = el('p', { dataset: { testid: 'highlight-summary' }, text: 'No scale or chord is highlighted.' });
    const board = el('div', { class: 'keyboard-stage' });
    const select = el('select', {
      id: 'highlight-select',
      'aria-label': 'Highlight a scale or chord',
      dataset: { testid: 'highlight' },
    });
    HIGHLIGHTS.forEach(([value, label]) => {
      select.append(el('option', { value, text: label }));
    });
    const down = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Octave down' });
    const up = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Octave up' });
    const midiBtn = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Use a MIDI keyboard', dataset: { testid: 'midi-btn' } });
    const midiStatus = el('p', { class: 'meta', role: 'status', dataset: { testid: 'midi-status' } });
    const keyboard = mountKeyboard(board, {
      audio,
      startMidi: 48,
      onNoteOn(midi) {
        last.textContent = `Playing ${keyboard.labelFor(midi)}`;
      },
      onNoteOff() {},
    });

    function spellingFrom(value) {
      if (!value) return null;
      const [kind, tonic, mode] = value.split(':');
      if (kind === 'scale') return { spelling: scaleSpellings(tonic, mode), name: prettyKey(tonic, mode) };
      if (kind === 'chord') return { spelling: chordSpellings(tonic, mode), name: `${prettyKey(tonic, mode)} chord` };
      return null;
    }

    function refresh() {
      const start = keyboard.getStart();
      down.disabled = start <= 36;
      up.disabled = start >= 60;
      range.textContent = formatRange(start, (midi) => keyboard.labelFor(midi));
      const picked = spellingFrom(select.value);
      if (picked) {
        keyboard.setHighlight(picked.spelling, picked.name);
        summary.textContent = `Highlighting ${picked.name}.`;
      } else {
        keyboard.setHighlight(null, '');
        summary.textContent = 'No scale or chord is highlighted.';
      }
    }

    select.addEventListener('change', refresh);
    down.addEventListener('click', () => {
      keyboard.setStart(Math.max(36, keyboard.getStart() - 12));
      refresh();
    });
    up.addEventListener('click', () => {
      keyboard.setStart(Math.min(60, keyboard.getStart() + 12));
      refresh();
    });
    midiBtn.addEventListener('click', () => connectMidi(keyboard, midiBtn, midiStatus));
    if (!navigator.requestMIDIAccess) {
      midiBtn.disabled = true;
      midiStatus.textContent = 'This browser does not offer Web MIDI. The on-screen keys and computer keys still work.';
    } else {
      midiStatus.textContent = 'Web MIDI is available. Connect only if you want a hardware keyboard.';
    }
    refresh();

    main.append(
      el('p', { class: 'eyebrow', text: 'Play' }),
      el('h1', { id: 'page-title', tabindex: '-1', text: 'Keyboard' }),
      el('p', { class: 'lede', text: 'Two octaves, from C to C. Click or tap a key, or use the letter row on your computer keyboard. The small label on each key is that letter.' }),
      el('div', { class: 'control-row' }, [
        el('label', { class: 'field', for: 'highlight-select' }, [
          el('span', { text: 'Highlight' }),
          select,
        ]),
        el('div', { class: 'button-row' }, [down, up]),
      ]),
      summary,
      range,
      last,
      board,
      el('p', { class: 'meta', text: 'White keys, left to right: A S D F G H J K L ; \' then Z X C V. Black keys: W E T Y U O P then 3 5 6. The octave buttons move the whole keyboard.' }),
      el('div', { class: 'button-row' }, [midiBtn]),
      midiStatus,
    );
    document.title = 'Keyboard · Nightstaff';
    return () => keyboard.destroy();
  }

  function render() {
    const route = parseRoute();
    if (route.name === 'ignore') {
      if (main.dataset.view) return;
    }
    const shown = route.name === 'ignore' ? { name: 'home' } : route;
    cleanup();
    cleanup = () => {};
    audio.stopAll();
    if (shown.name !== 'home') confirmReset = false;
    main.replaceChildren();
    delete main.dataset.testid;
    markNav(shown);
    if (shown.name === 'home') {
      main.dataset.view = 'home';
      cleanup = renderHome();
    } else if (shown.name === 'lesson') {
      main.dataset.view = `lesson-${shown.id}`;
      cleanup = renderLesson(shown.id);
    } else if (shown.name === 'ear') {
      main.dataset.view = 'ear';
      renderEarHub(main, progress);
      document.title = 'Ear training · Nightstaff';
    } else if (shown.name === 'ear-ex') {
      main.dataset.view = `ear-${shown.kind}`;
      cleanup = renderEarExercise(main, shown.kind, progress, audio, debug);
      document.title = 'Ear training · Nightstaff';
    } else if (shown.name === 'keyboard') {
      main.dataset.view = 'keyboard';
      cleanup = renderKeyboard();
    } else {
      main.dataset.view = 'missing';
      main.append(
        el('h1', { id: 'page-title', tabindex: '-1', text: 'That page is not on the path' }),
        el('p', { text: 'The address does not match a lesson or a practice page.' }),
        el('p', {}, [el('a', { href: '#/', text: 'Back to the path' })]),
      );
      document.title = 'Not found · Nightstaff';
    }
    main.dataset.testid = 'view-ready';
    focusTitle();
  }

  window.addEventListener('hashchange', () => {
    const hash = location.hash || '';
    if (hash && hash !== '#' && !hash.startsWith('#/')) return;
    render();
  });
  if (!location.hash) location.hash = '#/';
  else render();
}

function connectMidi(keyboard, button, status) {
  if (!navigator.requestMIDIAccess) {
    button.disabled = true;
    status.textContent = 'This browser does not offer Web MIDI. The on-screen keys and computer keys still work.';
    return;
  }
  button.disabled = true;
  status.textContent = 'Asking for MIDI access…';
  navigator.requestMIDIAccess().then((access) => {
    const describe = () => {
      const count = access.inputs.size;
      status.textContent = count
        ? `MIDI connected. ${count} input${count === 1 ? '' : 's'}.`
        : 'MIDI is allowed, but no inputs are connected.';
    };
    const onMessage = (event) => {
      const [statusByte, note, velocity] = event.data || [];
      if (!Number.isFinite(note)) return;
      const command = statusByte & 0xf0;
      if (command === 0x90 && velocity > 0) keyboard.press(note, true);
      else if (command === 0x80 || (command === 0x90 && velocity === 0)) keyboard.press(note, false);
    };
    access.inputs.forEach((input) => { input.onmidimessage = onMessage; });
    access.onstatechange = describe;
    describe();
    button.disabled = false;
  }).catch(() => {
    status.textContent = 'MIDI permission was not granted. The on-screen keys still work.';
    button.disabled = false;
  });
}

if (typeof document !== 'undefined') boot();
