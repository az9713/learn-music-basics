import { makeChallenge, BEAT_SECONDS } from './challenges.js';
import { el } from './dom.js';
import { mountKeyboard } from './keyboard.js';
import { recordEar, setLevel } from './storage.js';
import { chordSpellings, gradeRhythm, indefiniteArticle, label, spellIntervalUpper, spellMidi } from './theory.js';

const COPY = {
  notes: {
    title: 'Name the note',
    lede: 'Middle C plays first, as a reference. Then you hear one more note. Play that second note on the keyboard.',
    levels: ['C, E, and G only', 'The C major scale, C4 to C5', 'Every note from C4 to B4'],
  },
  intervals: {
    title: 'Name the interval',
    lede: 'Two notes play, lower one first. Pick the distance. You can hear them again, separately or together.',
    levels: ['Major 2nd, major 3rd, perfect 4th, perfect 5th, octave', 'Adds the minor 2nd, minor 3rd, and major 6th', 'Every interval from the minor 2nd through the octave'],
  },
  chords: {
    title: 'Major or minor',
    lede: 'Three notes sound together. Decide if the chord is major or minor. Hear the examples whenever you want a reminder.',
    levels: ['Roots C, F, and G', 'Adds D and A', 'More roots, and some chords are rolled'],
  },
  rhythm: {
    title: 'Echo the rhythm',
    lede: 'Hear the pattern. It stays lit while you listen, then hides. Tap it back. The Space bar also taps.',
    levels: ['Quarter notes across four beats', 'Adds eighth notes', 'Two measures, and the pattern stays hidden'],
  },
};

export function renderEarHub(main, progress) {
  const grid = el('div', { class: 'practice-grid' });
  [
    ['notes', 'Name the note', 'A reference, then one mystery note.'],
    ['intervals', 'Name the interval', 'How far apart are two notes?'],
    ['chords', 'Major or minor', 'Bright triad or dark triad.'],
    ['rhythm', 'Echo the rhythm', 'Hear a pattern, then tap it.'],
  ].forEach(([kind, title, blurb]) => {
    const row = progress.ear[kind];
    const stat = row.attempts
      ? `Best streak ${row.bestStreak} · ${Math.round((100 * row.correct) / row.attempts)}%`
      : 'Not tried yet';
    grid.append(el('a', { class: 'practice-card', href: `#/ear/${kind}` }, [
      el('h2', { text: title }),
      el('p', { text: blurb }),
      el('p', { class: 'meta', dataset: { testid: `ear-stat-${kind}` }, text: stat }),
    ]));
  });
  main.append(
    el('p', { class: 'eyebrow', text: 'Practice' }),
    el('h1', { id: 'page-title', tabindex: '-1', text: 'Ear training' }),
    el('p', { class: 'lede', text: 'Short listening games. Scores and best streaks stay in this browser.' }),
    grid,
  );
}

export function renderEarExercise(main, kind, progress, audio, debug) {
  const copy = COPY[kind];
  const row = progress.ear[kind];
  let level = row.level || 1;
  let streak = 0;
  let roundCorrect = 0;
  let roundAttempts = 0;
  let challenge = null;
  let locked = false;
  let cleanup = () => {};

  const streakEl = el('strong', { dataset: { testid: 'streak' }, text: '0' });
  const bestEl = el('strong', { dataset: { testid: 'best-streak' }, text: String(row.bestStreak || 0) });
  const roundEl = el('strong', { dataset: { testid: 'round-score' }, text: '0/0' });
  const levelNote = el('p', { class: 'meta', dataset: { testid: 'level-note' }, text: copy.levels[level - 1] });
  const stage = el('div', { class: 'ear-stage', dataset: { testid: 'ear-stage' } });
  const feedback = el('p', { class: 'feedback', role: 'status', dataset: { testid: 'feedback' } });
  const actions = el('div', { class: 'button-row' });

  const levelGroup = el('div', { class: 'level-switch', role: 'radiogroup', 'aria-label': 'Difficulty' });
  [1, 2, 3].forEach((value) => {
    const button = el('button', {
      type: 'button',
      class: 'btn btn-ghost',
      role: 'radio',
      text: `Level ${value}`,
      'aria-checked': value === level ? 'true' : 'false',
      tabindex: value === level ? '0' : '-1',
      on: { click: () => chooseLevel(value) },
    });
    button.dataset.level = String(value);
    levelGroup.append(button);
  });

  main.append(
    el('p', { class: 'crumb' }, [el('a', { href: '#/ear', text: 'Ear training' })]),
    el('p', { class: 'eyebrow', text: 'Listening' }),
    el('h1', { id: 'page-title', tabindex: '-1', text: copy.title }),
    el('p', { class: 'lede', text: copy.lede }),
    levelGroup,
    levelNote,
    el('div', { class: 'stat-row' }, [
      el('p', {}, ['Streak ', streakEl]),
      el('p', {}, ['Best ', bestEl]),
      el('p', {}, ['This round ', roundEl]),
    ]),
    stage,
    feedback,
    actions,
  );

  function refreshStats() {
    streakEl.textContent = String(streak);
    bestEl.textContent = String(progress.ear[kind].bestStreak || 0);
    roundEl.textContent = `${roundCorrect}/${roundAttempts}`;
    levelGroup.querySelectorAll('button').forEach((button) => {
      const on = Number(button.dataset.level) === level;
      button.setAttribute('aria-checked', on ? 'true' : 'false');
      button.tabIndex = on ? 0 : -1;
      button.classList.toggle('is-selected', on);
    });
    levelNote.textContent = copy.levels[level - 1];
  }

  function chooseLevel(value) {
    level = value;
    setLevel(progress, kind, level);
    streak = 0;
    challenge = null;
    locked = false;
    feedback.textContent = '';
    feedback.className = 'feedback';
    refreshStats();
    showIdle();
  }

  function showIdle() {
    cleanup();
    cleanup = () => {};
    stage.replaceChildren(el('p', { text: 'Press the button when you are ready to listen.' }));
    actions.replaceChildren(el('button', {
      type: 'button',
      class: 'btn btn-primary',
      text: kind === 'rhythm' ? 'Hear a pattern' : 'Hear one',
      dataset: { testid: 'ear-start' },
      on: { click: () => begin(true) },
    }));
    debug.setChallenge(null);
  }

  function begin(forceNew) {
    audio.unlock();
    if (forceNew || !challenge) challenge = makeChallenge(kind, level);
    locked = false;
    debug.setChallenge(challenge);
    feedback.textContent = '';
    feedback.className = 'feedback';
    if (kind === 'notes') mountNotes();
    else if (kind === 'intervals') mountIntervals();
    else if (kind === 'chords') mountChords();
    else mountRhythm();
  }

  function grade(correct, detail) {
    if (locked) return;
    locked = true;
    roundAttempts += 1;
    if (correct) {
      streak += 1;
      roundCorrect += 1;
    } else streak = 0;
    recordEar(progress, kind, { correct, streak });
    refreshStats();
    feedback.classList.add(correct ? 'is-good' : 'is-bad');
    feedback.textContent = detail;
  }

  function nextButton(labelText = 'Next') {
    actions.replaceChildren(el('button', {
      type: 'button',
      class: 'btn btn-primary',
      text: labelText,
      dataset: { testid: 'ear-next' },
      on: { click: () => begin(true) },
    }));
  }

  function mountNotes() {
    cleanup();
    const board = el('div', { class: 'demo-board' });
    const replay = el('div', { class: 'button-row' });
    stage.replaceChildren(
      el('p', { text: 'Reference first, then the mystery note.' }),
      replay,
      board,
    );
    const keyboard = mountKeyboard(board, {
      audio,
      startMidi: 60,
      computer: true,
      enabled: challenge.enabled,
      onNoteOn(midi) {
        const played = label(midi, 'sharp');
        if (midi === challenge.midi) grade(true, `Yes. That was ${challenge.label}.`);
        else grade(false, `Not yet. That was ${challenge.label}. You played ${played}.`);
        if (locked) nextButton('Next note');
      },
    });
    keyboard.setEnabled(challenge.enabled);
    function playPair() {
      audio.unlock();
      audio.play(challenge.ref, { duration: 0.5 });
      audio.play(challenge.midi, { when: 0.7, duration: 0.7 });
    }
    replay.append(
      button('Play reference', () => { audio.unlock(); audio.play(challenge.ref, { duration: 0.55 }); }),
      button('Play mystery note', () => { audio.unlock(); audio.play(challenge.midi, { duration: 0.7 }); }, true),
    );
    actions.replaceChildren();
    playPair();
    cleanup = () => keyboard.destroy();
  }

  function mountIntervals() {
    cleanup();
    const board = el('div', { class: 'demo-board' });
    const choiceRow = el('div', { class: 'choice-list', role: 'group', 'aria-label': 'Intervals' });
    stage.replaceChildren(el('p', { text: 'Pick the interval you heard.' }), board, choiceRow);
    const keyboard = mountKeyboard(board, { audio, startMidi: 48, computer: false });
    function highlight() {
      const upper = spellIntervalUpper(challenge.from, challenge.semi);
      const lower = spellMidi(challenge.from, 'sharp');
      keyboard.setHighlight({
        byPc: new Map([
          [((challenge.from % 12) + 12) % 12, lower],
          [((upper.midi % 12) + 12) % 12, upper],
        ]),
        prefer: upper.acc < 0 ? 'flat' : 'sharp',
        rootPc: ((challenge.from % 12) + 12) % 12,
      }, challenge.name);
    }
    function play(together) {
      audio.unlock();
      if (together) {
        audio.play(challenge.from, { duration: 1 });
        audio.play(challenge.to, { duration: 1 });
      } else {
        audio.play(challenge.from, { duration: 0.5 });
        audio.play(challenge.to, { when: 0.55, duration: 0.6 });
      }
    }
    challenge.choices.forEach((name) => {
      choiceRow.append(el('button', {
        type: 'button',
        class: 'choice',
        text: name,
        dataset: { testid: 'ear-choice', value: name },
        on: { click: () => {
          const ok = name === challenge.name;
          const article = indefiniteArticle(challenge.name);
          grade(ok, ok ? `Yes. That was ${article} ${challenge.name}.` : `Not yet. That was ${article} ${challenge.name}.`);
          highlight();
          choiceRow.querySelectorAll('button').forEach((button) => {
            button.disabled = true;
            if (button.dataset.value === challenge.name) button.classList.add('is-correct');
            else if (button.dataset.value === name && !ok) button.classList.add('is-wrong');
          });
          nextButton('Next interval');
        } },
      }));
    });
    actions.replaceChildren(
      button('Hear it again', () => play(false)),
      button('Hear together', () => play(true)),
    );
    play(false);
    cleanup = () => keyboard.destroy();
  }

  function mountChords() {
    cleanup();
    const board = el('div', { class: 'demo-board' });
    const choiceRow = el('div', { class: 'choice-list', role: 'group', 'aria-label': 'Chord quality' });
    stage.replaceChildren(el('p', { text: 'Major or minor?' }), board, choiceRow);
    const keyboard = mountKeyboard(board, { audio, startMidi: 48, computer: false });
    function playChord(tonic, quality, rolled, when = 0) {
      const notes = chordSpellings(tonic, quality).notes;
      audio.unlock();
      if (rolled) notes.forEach((note, index) => audio.play(note.midi, { when: when + index * 0.16, duration: 0.7 }));
      else notes.forEach((note) => audio.play(note.midi, { when, duration: 1.05 }));
      return notes;
    }
    let revealed = false;
    function playMystery() {
      playChord(challenge.tonic, challenge.quality, challenge.rolled);
    }
    function revealChord() {
      revealed = true;
      const spelling = chordSpellings(challenge.tonic, challenge.quality);
      keyboard.setHighlight(spelling, `${challenge.tonic} ${challenge.quality}`);
    }
    ['major', 'minor'].forEach((quality) => {
      const pretty = quality === 'major' ? 'Major' : 'Minor';
      choiceRow.append(el('button', {
        type: 'button',
        class: 'choice',
        text: pretty,
        dataset: { testid: 'ear-choice', value: quality },
        on: { click: () => {
          const ok = quality === challenge.quality;
          const prettyAnswer = challenge.quality === 'major' ? 'major' : 'minor';
          grade(ok, ok ? `Yes. That chord was ${prettyAnswer}.` : `Not yet. That chord was ${prettyAnswer}.`);
          revealChord();
          choiceRow.querySelectorAll('button').forEach((button) => {
            button.disabled = true;
            if (button.dataset.value === challenge.quality) button.classList.add('is-correct');
            else if (button.dataset.value === quality && !ok) button.classList.add('is-wrong');
          });
          nextButton('Next chord');
        } },
      }));
    });
    actions.replaceChildren(
      button('Hear C major', () => playChord('C', 'major', false)),
      button('Hear C minor', () => playChord('C', 'minor', false)),
      button('Hear the chord again', () => {
        if (revealed) revealChord();
        playMystery();
      }, true),
    );
    playMystery();
    cleanup = () => keyboard.destroy();
  }

  function mountRhythm() {
    cleanup();
    const timers = [];
    let interval = 0;
    let answering = false;
    let taps = [];
    let answerStart = 0;
    const phase = el('p', { class: 'count-readout', dataset: { testid: 'rhythm-phase' }, text: 'Listen' });
    const countIn = el('p', { dataset: { testid: 'count-in' }, text: '' });
    const grid = el('div', { class: 'beat-row' });
    const tapCount = el('strong', { dataset: { testid: 'tap-count' }, text: '0' });
    stage.replaceChildren(
      phase,
      countIn,
      grid,
      el('p', {}, ['Taps ', tapCount]),
    );
    const reveal = level < 3;
    const cells = [];
    const count = Math.round(challenge.lengthBeats / challenge.step);
    for (let i = 0; i < count; i += 1) {
      const beat = Number((i * challenge.step).toFixed(2));
      const expected = challenge.beats.some((item) => Math.abs(item - beat) < 0.001);
      const cell = el('div', { class: 'beat-cell', text: expected && reveal ? '●' : '' });
      if (expected && reveal) cell.dataset.hit = 'true';
      cell.dataset.beat = String(beat);
      cells.push(cell);
      grid.append(cell);
    }

    function playPattern() {
      audio.unlock();
      phase.textContent = 'Listen';
      for (let i = 0; i < 4; i += 1) {
        const id = setTimeout(() => {
          audio.tick(0, i === 0);
          countIn.textContent = `Count ${i + 1}`;
        }, i * BEAT_SECONDS * 1000);
        timers.push(id);
      }
      challenge.beats.forEach((beat) => {
        const at = (4 + beat) * BEAT_SECONDS * 1000;
        const id = setTimeout(() => {
          audio.tick(0, beat === 0);
          countIn.textContent = 'Pattern';
          cells.forEach((cell) => {
            cell.classList.toggle('is-on', Math.abs(Number(cell.dataset.beat) - beat) < 0.001);
          });
        }, at);
        timers.push(id);
      });
    }

    function beginAnswer() {
      audio.unlock();
      timers.forEach((id) => clearTimeout(id));
      timers.length = 0;
      taps = [];
      tapCount.textContent = '0';
      answering = true;
      answerStart = audio.clock();
      phase.textContent = 'Your turn';
      countIn.textContent = 'Tap the rhythm';
      cells.forEach((cell) => {
        cell.classList.remove('is-on');
        delete cell.dataset.hit;
        cell.textContent = '';
      });
      clearInterval(interval);
      interval = setInterval(() => {
        if (!answering) return;
        const beatsNow = (audio.clock() - answerStart) / BEAT_SECONDS;
        const stepIndex = Math.floor(beatsNow / challenge.step + 0.0001);
        cells.forEach((cell, index) => cell.classList.toggle('is-on', index === stepIndex));
        if (beatsNow >= challenge.lengthBeats) finish();
      }, 40);
    }

    function tap() {
      if (!answering) return;
      const beat = (audio.clock() - answerStart) / BEAT_SECONDS;
      taps.push(beat);
      tapCount.textContent = String(taps.length);
      audio.tick(0, false);
    }

    function finish() {
      if (!answering) return;
      answering = false;
      clearInterval(interval);
      cells.forEach((cell) => cell.classList.remove('is-on'));
      const result = gradeRhythm(challenge.beats, taps);
      const ok = result.percent >= 80;
      const extra = result.extras ? `, with ${result.extras} extra` : '';
      if (!locked) {
        roundAttempts += 1;
        if (ok) {
          streak += 1;
          roundCorrect += 1;
        } else streak = 0;
        recordEar(progress, kind, { correct: ok, streak, percent: result.percent });
        locked = true;
        refreshStats();
      }
      feedback.className = `feedback ${ok ? 'is-good' : 'is-bad'}`;
      feedback.textContent = ok
        ? `Yes. You matched ${result.hits} of ${result.total} taps. ${result.percent}%.`
        : `Not yet. You matched ${result.hits} of ${result.total} taps${extra}. ${result.percent}%.`;
      phase.textContent = 'Result';
      nextButton('Next pattern');
    }

    debug.setRhythm({
      begin: beginAnswer,
      start: () => answerStart,
    });

    const onKey = (event) => {
      if (event.code !== 'Space' || !answering) return;
      if (event.target && event.target.closest && event.target.closest('button, a, input, textarea, select')) return;
      event.preventDefault();
      tap();
    };
    window.addEventListener('keydown', onKey);

    actions.replaceChildren(
      el('button', {
        type: 'button',
        class: 'btn btn-primary',
        text: 'Hear the pattern',
        dataset: { testid: 'rhythm-play' },
        on: { click: () => playPattern() },
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-ghost',
        text: 'Your turn',
        dataset: { testid: 'rhythm-answer' },
        on: { click: beginAnswer },
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-primary',
        text: 'Tap',
        dataset: { testid: 'rhythm-tap' },
        on: { click: tap },
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-ghost',
        text: 'Done',
        dataset: { testid: 'rhythm-done' },
        on: { click: finish },
      }),
    );
    playPattern();
    cleanup = () => {
      timers.forEach((id) => clearTimeout(id));
      clearInterval(interval);
      window.removeEventListener('keydown', onKey);
      debug.setRhythm(null);
    };
  }

  function button(text, onClick, primary = false) {
    return el('button', {
      type: 'button',
      class: primary ? 'btn btn-primary' : 'btn btn-ghost',
      text,
      on: { click: onClick },
    });
  }

  refreshStats();
  showIdle();
  return () => {
    cleanup();
    debug.setChallenge(null);
  };
}
