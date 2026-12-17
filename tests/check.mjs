import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lessons } from '../js/lessons.js';
import { assertFacts, assertQuestion, formatSpelled, gradeQuiz, gradeRhythm, indefiniteArticle, scaleNameList, spellIntervalUpper } from '../js/theory.js';
import { sanitize } from '../js/storage.js';
import { demoNames } from '../js/demos.js';
import { makeChallenge, RHYTHM_BANK } from '../js/challenges.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACTS = process.env.NIGHTSTAFF_ARTIFACTS
  ? path.resolve(process.env.NIGHTSTAFF_ARTIFACTS)
  : path.join(ROOT, 'test-artifacts');
const unitOnly = process.argv.includes('--unit-only');

const failures = [];
function check(cond, message) {
  if (!cond) failures.push(message);
}

function channel(hex, index) {
  const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function contrast(hexA, hexB) {
  const lum = (hex) => 0.2126 * channel(hex, 0) + 0.7152 * channel(hex, 1) + 0.0722 * channel(hex, 2);
  const hi = Math.max(lum(hexA), lum(hexB));
  const lo = Math.min(lum(hexA), lum(hexB));
  return (hi + 0.05) / (lo + 0.05);
}

function seq(values) {
  let index = 0;
  return () => values[Math.min(index++, values.length - 1)];
}

function runUnit() {
  assertFacts();
  lessons.forEach((lesson) => {
    check(demoNames.includes(lesson.demo), `missing demo ${lesson.demo}`);
    check(lesson.quiz.length === 4, `lesson ${lesson.id} quiz length`);
    lesson.quiz.forEach((question, index) => assertQuestion(question, `L${lesson.id} Q${index + 1}`));
  });
  const sample = gradeQuiz([{ answer: 1 }, { answer: 0 }], [1, 2]);
  check(sample.correct === 1 && sample.percent === 50, 'gradeQuiz');
  const exact = gradeRhythm([0, 1, 2, 3], [0, 1, 2, 3]);
  check(exact.percent === 100 && exact.hits === 4, 'gradeRhythm exact');
  const missing = gradeRhythm([0, 1, 2, 3], [0, 1, 2]);
  check(missing.hits === 3 && missing.percent === 75, 'gradeRhythm missing');
  const extra = gradeRhythm([0, 1, 2, 3], [0, 1, 2, 3, 3.5]);
  check(extra.hits === 4 && extra.extras === 1 && extra.percent === 75, 'gradeRhythm extra');
  const near = gradeRhythm([0, 2], [0.2, 1.8]);
  check(near.percent === 100, 'gradeRhythm tolerance');
  check(scaleNameList('G', 'major') === 'G A B C D E F♯ G', 'G major names');
  check(scaleNameList('F', 'major') === 'F G A B♭ C D E F', 'F major names');
  check(scaleNameList('Bb', 'major').startsWith('B♭'), 'Bb major names');

  const minorThird = spellIntervalUpper(60, 3);
  check(formatSpelled(minorThird.letter, minorThird.acc, minorThird.octave) === 'E♭4', 'minor third spelling');
  const octave = spellIntervalUpper(60, 12);
  check(formatSpelled(octave.letter, octave.acc, octave.octave) === 'C5', 'octave spelling');
  check(indefiniteArticle('Octave') === 'an' && indefiniteArticle('octave') === 'an', 'article an');
  check(indefiniteArticle('Major 2nd') === 'a' && indefiniteArticle('Perfect 5th') === 'a', 'article a');
  const failed = sanitize({ lessons: { 2: { completed: true, best: 0, last: 0, attempts: 1 } } });
  check(failed.lessons['2'].completed === false && failed.lessons['2'].best === 0, 'below 50% is not finished');
  const passed = sanitize({ lessons: { 2: { completed: false, best: 50, last: 50, attempts: 1 } } });
  check(passed.lessons['2'].completed === true, '50% is finished');
  const lightBlock = requireText('css/styles.css').split('[data-theme="light"]')[1].split('}')[0];
  const copper = (lightBlock.match(/--copper:\s*(#[0-9a-fA-F]{6})/) || [])[1];
  const onCopper = (lightBlock.match(/--on-copper:\s*(#[0-9a-fA-F]{6})/) || [])[1];
  const ink = (lightBlock.match(/--ink:\s*(#[0-9a-fA-F]{6})/) || [])[1];
  const panel = (lightBlock.match(/--panel:\s*(#[0-9a-fA-F]{6})/) || [])[1];
  check(contrast(copper, ink) >= 4.5, `brand contrast ${contrast(copper, ink)}`);
  check(contrast(copper, panel) >= 4.5, `lesson number contrast ${contrast(copper, panel)}`);
  check(contrast(onCopper, copper) >= 4.5, `button contrast ${contrast(onCopper, copper)}`);
  check(requireText('css/styles.css').includes('--copper: #e0a06a'), 'dark copper unchanged');

  const notes = makeChallenge('notes', 1, seq([0]));
  check(notes.midi === 60 && notes.ref === 60, 'notes challenge');
  const interval = makeChallenge('intervals', 1, seq([0, 0]));
  check(interval.semi === 2 && interval.from === 60 && interval.name === 'Major 2nd', 'interval challenge');
  const chord = makeChallenge('chords', 1, seq([0.1, 0]));
  check(chord.quality === 'major' && chord.tonic === 'C' && chord.midis.join(',') === '60,64,67', 'chord challenge');
  const rhythm = makeChallenge('rhythm', 1, seq([0]));
  check(rhythm.beats.join(',') === RHYTHM_BANK[1][0].join(','), 'rhythm challenge');

  const banned = [];
  const files = [
    'index.html', 'css/styles.css',
    ...['app', 'audio', 'challenges', 'demos', 'dom', 'ear', 'keyboard', 'lessons', 'quiz', 'staff', 'storage', 'theory'].map((name) => `js/${name}.js`),
  ];
  const uuid = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  files.forEach((rel) => {
    const text = existsSync(path.join(ROOT, rel)) ? requireText(rel) : '';
    if (!text) banned.push(`missing ${rel}`);
    if (/\/Users\/|\/home\/|localhost\.localdomain/.test(text)) banned.push(`personal path in ${rel}`);
    if (uuid.test(text)) banned.push(`uuid in ${rel}`);
    if (/\b(google-analytics|gtag\(|googletagmanager|segment\.com|plausible)\b/i.test(text)) banned.push(`analytics in ${rel}`);
    const urls = text.match(/https?:\/\/[^\s'")]+/g) || [];
    urls.forEach((url) => {
      if (url.startsWith('http://www.w3.org/2000/svg')) return;
      banned.push(`external url in ${rel}: ${url}`);
    });
    if (/(?:src|href)\s*=\s*["']\//.test(text)) banned.push(`root-absolute asset in ${rel}`);
  });
  banned.forEach((item) => check(false, item));
}

function requireText(rel) {
  return readFileSync(path.join(ROOT, rel), 'utf8');
}

async function loadPlaywright() {
  const candidates = [];
  if (process.env.PLAYWRIGHT_PATH) candidates.push(process.env.PLAYWRIGHT_PATH);
  String(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean).forEach((dir) => {
    candidates.push(path.join(dir, 'playwright', 'index.mjs'));
  });
  candidates.push(path.join(ROOT, 'node_modules', 'playwright', 'index.mjs'));
  const file = candidates.find((item) => existsSync(item));
  if (!file) throw new Error('Playwright is not installed. Set NODE_PATH to the folder that contains the playwright package.');
  return import(pathToFileURL(file).href);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function startServer() {
  const prefixes = ['', '/learn-music-basics'];
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(url.pathname);
    const prefix = prefixes.find((item) => item && (pathname === item || pathname.startsWith(`${item}/`)));
    if (prefix) pathname = pathname.slice(prefix.length) || '/';
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.normalize(path.join(ROOT, pathname));
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('no');
      return;
    }
    readFile(file).then((buf) => {
      const type = TYPES[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(buf);
    }).catch(() => {
      res.writeHead(404);
      res.end('not found');
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.fonts && document.fonts.ready) return document.fonts.ready;
    return null;
  });
  await page.evaluate(() => {
    const top = document.querySelector('.top');
    if (top) top.style.position = 'static';
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  });
  const file = path.join(ARTIFACTS, name);
  await page.screenshot({ path: file, fullPage: true });
  const size = (await readFile(file)).length;
  check(size > 1000, `${name} screenshot too small`);
  return file;
}

async function openRoute(page, base, hash) {
  await page.goto(`${base}${hash}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="view-ready"]', { timeout: 8000 });
  await page.waitForSelector('h1');
}

async function exercise(page, base, shots) {
  const evidence = base.includes('learn-music-basics');
  const routes = [
    ['#/', 'home', 'Your path'],
    ...lessons.map((lesson) => [`#/lesson/${lesson.id}`, `lesson-${lesson.id}`, lesson.title]),
    ['#/ear', 'ear', 'Ear training'],
    ['#/ear/notes', 'ear-notes', 'Name the note'],
    ['#/ear/intervals', 'ear-intervals', 'Name the interval'],
    ['#/ear/chords', 'ear-chords', 'Major or minor'],
    ['#/ear/rhythm', 'ear-rhythm', 'Echo the rhythm'],
    ['#/keyboard', 'keyboard', 'Keyboard'],
    ['#/missing-page', 'missing', 'That page is not on the path'],
  ];
  for (const [hash, view, title] of routes) {
    await openRoute(page, base, hash);
    const found = await page.evaluate(() => ({
      view: document.querySelector('main').dataset.view,
      title: document.querySelector('h1').textContent,
      count: document.querySelectorAll('h1').length,
    }));
    check(found.view === view, `${base}${hash} view ${found.view} !== ${view}`);
    check(found.title === title, `${base}${hash} title ${found.title}`);
    check(found.count === 1, `${base}${hash} h1 count ${found.count}`);
  }

  await openRoute(page, base, '#/');
  const ink = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim());
  check(ink === '#1a2332', `ink token ${ink}`);
  if (shots) await shot(page, 'home-desktop.png');

  await openRoute(page, base, '#/lesson/2');
  await page.locator('[data-skip-link]').focus();
  await page.keyboard.press('Enter');
  const skip = await page.evaluate(() => ({
    view: document.querySelector('main').dataset.view,
    hash: location.hash,
    active: document.activeElement && document.activeElement.id,
    title: document.querySelector('h1').textContent,
  }));
  check(skip.view === 'lesson-2' && skip.hash === '#/lesson/2', `skip link left the lesson: ${JSON.stringify(skip)}`);
  check(skip.active === 'main', `skip link focus ${skip.active}`);
  check(skip.title === 'Octaves', 'skip link kept the lesson title');
  if (evidence) await shot(page, 'item01-skip-link.png');

  await openRoute(page, base, '#/lesson/1/2');
  check(await page.evaluate(() => document.querySelector('main').dataset.view) === 'missing', 'extra lesson segment');
  check((await page.textContent('h1')) === 'That page is not on the path', 'extra segment title');
  if (evidence) await shot(page, 'item12-extra-segment.png');
  await openRoute(page, base, '#/lesson/01');
  check(await page.evaluate(() => document.querySelector('main').dataset.view) === 'missing', 'padded lesson id');

  await openRoute(page, base, '#/lesson/5');
  const staffRoles = await page.evaluate(() => {
    const staff = document.querySelector('.staff');
    return {
      role: staff && staff.getAttribute('role'),
      hidden: staff && staff.getAttribute('aria-hidden'),
      buttons: staff ? staff.querySelectorAll('[role="button"]').length : 0,
    };
  });
  check(staffRoles.role === 'group' && staffRoles.hidden !== 'true' && staffRoles.buttons > 0, `staff semantics ${JSON.stringify(staffRoles)}`);
  if (evidence) await writeFile(path.join(ARTIFACTS, 'item07-staff-roles.json'), `${JSON.stringify(staffRoles, null, 2)}\n`);

  await openRoute(page, base, '#/keyboard');
  await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  await page.keyboard.down('a');
  const down = await page.getAttribute('[data-midi="48"]', 'data-active');
  check(down === 'true', 'computer key A did not play C3');
  await page.keyboard.up('a');
  const up = await page.getAttribute('[data-midi="48"]', 'data-active');
  check(up === 'false', 'computer key A stayed down');
  const key = page.locator('[data-midi="64"]');
  await key.dispatchEvent('pointerdown');
  check(await key.getAttribute('data-active') === 'true', 'pointer did not press E4');
  await key.dispatchEvent('pointerup');

  await page.selectOption('[data-testid="highlight"]', 'scale:G:major');
  await page.waitForSelector('[data-midi="66"][data-highlighted="true"]');
  check(await page.getAttribute('[data-midi="65"]', 'data-highlighted') === null, 'F4 should stay outside G major');
  check(await page.getAttribute('[data-midi="67"]', 'data-root') === 'true', 'G4 should be the scale root');
  const keyName = await page.evaluate(() => {
    const key = document.querySelector('[data-midi="48"]');
    return { aria: key.getAttribute('aria-label'), text: key.textContent };
  });
  check(keyName.aria.startsWith(keyName.text.trim()), `aria label ${keyName.aria} should contain ${keyName.text.trim()}`);
  if (evidence) {
    const labels = await page.locator('.key').evaluateAll((nodes) => nodes.map((node) => ({
      text: node.textContent,
      aria: node.getAttribute('aria-label'),
    })));
    await writeFile(path.join(ARTIFACTS, 'item08-key-labels.json'), `${JSON.stringify(labels, null, 2)}\n`);
  }
  const summary = await page.textContent('[data-testid="highlight-summary"]');
  check(summary.includes('G major'), 'highlight summary');
  if (shots) await shot(page, 'keyboard-scale.png');
  await page.getByRole('button', { name: 'Octave up' }).click();
  const range = await page.textContent('[data-testid="range-label"]');
  const first = await page.locator('.key.white').first().getAttribute('data-midi');
  check(range.includes('C4') && range.includes('C6'), `range after octave up ${range}`);
  check(first === '60', `first key ${first}`);

  await openRoute(page, base, '#/lesson/1');
  const quiz = lessons[0].quiz;
  const wrong = quiz[0].choices.findIndex((_, index) => index !== quiz[0].answer);
  await page.locator(`[data-testid="choice"][data-choice="${wrong}"]`).click();
  await page.waitForSelector('[data-testid="quiz-feedback"]');
  check((await page.textContent('[data-testid="quiz-feedback"]')).startsWith('Not yet.'), 'wrong answer feedback');
  await page.waitForFunction(() => document.activeElement && document.activeElement.dataset.testid === 'quiz-feedback');
  check(await page.evaluate(() => document.activeElement.dataset.testid) === 'quiz-feedback', 'focus stays on quiz feedback');
  await page.locator('[data-testid="quiz-next"]').click();
  for (let index = 1; index < quiz.length; index += 1) {
    await page.locator(`[data-testid="choice"][data-choice="${quiz[index].answer}"]`).click();
    if (index < quiz.length - 1) await page.locator('[data-testid="quiz-next"]').click();
  }
  check((await page.textContent('[data-testid="quiz-score"]')).includes('3 of 4'), 'partial quiz score');
  await page.locator('[data-testid="quiz-retry"]').click();
  for (let index = 0; index < quiz.length; index += 1) {
    await page.locator(`[data-testid="choice"][data-choice="${quiz[index].answer}"]`).click();
    if (index < quiz.length - 1) await page.locator('[data-testid="quiz-next"]').click();
  }
  check((await page.textContent('[data-testid="quiz-score"]')).includes('4 of 4'), 'perfect quiz score');
  await openRoute(page, base, '#/');
  check((await page.textContent('[data-testid="lesson-status-1"]')).includes('Finished · best 100%'), 'home saved score');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="view-ready"]');
  check((await page.textContent('[data-testid="lesson-status-1"]')).includes('Finished · best 100%'), 'score survived reload');

  await openRoute(page, base, '#/lesson/2');
  for (const question of lessons[1].quiz) {
    const miss = question.choices.findIndex((_, index) => index !== question.answer);
    await page.locator(`[data-testid="choice"][data-choice="${miss}"]`).click();
    if (await page.locator('[data-testid="quiz-next"]').count()) {
      await page.locator('[data-testid="quiz-next"]').click();
    }
  }
  check((await page.textContent('[data-testid="quiz-score"]')).includes('0 of 4'), 'zero score');
  await openRoute(page, base, '#/');
  check((await page.textContent('[data-testid="lesson-status-2"]')) === 'Tried · best 0%', 'low score is tried, not finished');
  check((await page.textContent('[data-testid="progress-count"]')) === '1 of 14 lessons finished', 'unfinished lesson is not counted');
  if (evidence) await shot(page, 'item11-tried-score.png');

  await openRoute(page, base, '#/lesson/7');
  const staffAnswer = lessons[6].quiz[0].answer;
  await page.locator(`[data-testid="choice"][data-choice="${staffAnswer}"]`).click();
  await page.waitForSelector('.feedback.is-good');
  check((await page.textContent('[data-testid="staff-desc"]')).includes('line') || (await page.textContent('[data-testid="staff-desc"]')).includes('space') || (await page.textContent('[data-testid="staff-desc"]')).includes('ledger'), 'staff description');
  const revealed = await page.textContent('[data-testid="staff-desc"]');
  check(!/\bE4\b|\bG4\b|\bB4\b|\bC4\b/.test(revealed), `staff description leaked a name: ${revealed}`);
  if (shots) await shot(page, 'lesson-quiz.png');

  await openRoute(page, base, '#/ear/notes');
  check(await page.textContent('[data-testid="streak"]') === '0', 'streak starts at 0');
  await page.locator('[data-testid="ear-start"]').click();
  await page.waitForSelector('[data-midi="60"]');
  const note = await page.evaluate(() => window.nightstaff.getChallenge());
  await page.locator(`[data-midi="${note.midi}"]`).dispatchEvent('pointerdown');
  await page.waitForFunction(() => document.querySelector('[data-testid="streak"]').textContent === '1');
  check((await page.textContent('[data-testid="feedback"]')).startsWith('Yes.'), 'note answer');
  if (shots) await shot(page, 'ear-notes.png');
  await page.locator('[data-testid="ear-next"]').click();
  await page.waitForFunction(() => window.nightstaff.getChallenge());
  const nextNote = await page.evaluate(() => window.nightstaff.getChallenge());
  const miss = nextNote.enabled.find((midi) => midi !== nextNote.midi);
  await page.locator(`[data-midi="${miss}"]`).dispatchEvent('pointerdown');
  await page.waitForFunction(() => document.querySelector('[data-testid="streak"]').textContent === '0');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="best-streak"]');
  check(await page.textContent('[data-testid="best-streak"]') === '1', 'ear streak survived reload');

  await openRoute(page, base, '#/ear/intervals');
  await page.locator('[data-testid="ear-start"]').click();
  await page.waitForSelector('[data-testid="ear-choice"]');
  const intervalName = await page.evaluate(() => window.nightstaff.getChallenge().name);
  check(await page.locator('[data-highlighted="true"]').count() === 0, 'interval highlighted before the answer');
  const intervalLabels = await page.locator('.key').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') || ''));
  check(intervalLabels.every((label) => !label.includes(intervalName)), `interval name leaked: ${intervalName}`);
  await page.locator(`[data-testid="ear-choice"][data-value="${intervalName}"]`).click();
  await page.waitForSelector('.feedback.is-good');
  const intervalFeedback = await page.textContent('[data-testid="feedback"]');
  const intervalArticle = /^[aeiou]/i.test(intervalName) ? 'an' : 'a';
  check(intervalFeedback.includes(`${intervalArticle} ${intervalName}`), `interval grammar ${intervalFeedback}`);
  check(await page.locator('[data-highlighted="true"]').count() > 0, 'interval reveals after the answer');
  if (shots) await shot(page, 'ear-intervals.png');

  await openRoute(page, base, '#/ear/chords');
  await page.locator('[data-testid="ear-start"]').click();
  await page.waitForSelector('[data-testid="ear-choice"]');
  const quality = await page.evaluate(() => window.nightstaff.getChallenge().quality);
  check(await page.locator('[data-highlighted="true"]').count() === 0, 'chord highlighted before the answer');
  const chordLabels = await page.locator('.key').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') || ''));
  check(chordLabels.every((label) => !/\bmajor\b|\bminor\b/i.test(label)), 'chord quality leaked into key names');
  if (evidence) await shot(page, 'item02-chords-before-answer.png');
  await page.locator(`[data-testid="ear-choice"][data-value="${quality}"]`).click();
  await page.waitForSelector('.feedback.is-good');
  check(await page.locator('[data-highlighted="true"]').count() > 0, 'chord reveals after the answer');
  if (shots) await shot(page, 'ear-chords.png');

  await openRoute(page, base, '#/lesson/12');
  await page.locator('#interval-kind').selectOption('3');
  const minorCaption = await page.textContent('[data-testid="demo-caption"]');
  check(minorCaption.includes('E♭4') && minorCaption.includes('a minor 3rd'), `minor third caption ${minorCaption}`);
  check(!minorCaption.includes('D♯') && !minorCaption.includes('D#'), 'minor third used a sharp spelling');
  await page.locator('#interval-kind').selectOption('12');
  const octaveCaption = await page.textContent('[data-testid="demo-caption"]');
  check(octaveCaption.includes('is an octave'), `octave caption ${octaveCaption}`);
  if (evidence) await shot(page, 'item04-interval-spelling.png');

  await openRoute(page, base, '#/ear/rhythm');
  await page.locator('[data-testid="ear-start"]').click();
  await page.waitForSelector('[data-hit="true"]');
  if (shots) await shot(page, 'ear-rhythm.png');
  await page.evaluate(() => {
    let now = 0;
    window.nightstaff.setClock(() => now);
    window.__clock = (value) => { now = value; };
  });
  await page.locator('[data-testid="rhythm-answer"]').click();
  const beats = await page.evaluate(() => window.nightstaff.getChallenge().beats);
  const beatSeconds = await page.evaluate(() => window.nightstaff.beatSeconds());
  const start = await page.evaluate(() => window.nightstaff.rhythmStart());
  for (const beat of beats) {
    await page.evaluate(({ at }) => window.__clock(at), { at: start + beat * beatSeconds });
    await page.locator('[data-testid="rhythm-tap"]').click();
  }
  await page.locator('[data-testid="rhythm-done"]').click();
  const rhythmFeedback = await page.textContent('[data-testid="feedback"]');
  check(rhythmFeedback.includes('100%'), `rhythm score ${rhythmFeedback}`);

  await openRoute(page, base, '#/');
  await page.locator('[data-testid="reset-progress"]').click();
  await page.locator('[data-testid="reset-confirm"]').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="lesson-status-1"]').textContent === 'Not started');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="view-ready"]');
  check((await page.textContent('[data-testid="lesson-status-1"]')) === 'Not started', 'reset survived reload');
  check(await page.textContent('[data-testid="progress-count"]') === '0 of 14 lessons finished', 'reset count');

  await page.locator('[data-testid="theme-toggle"]').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="view-ready"]');
  check(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'theme survived reload');
}

async function labelsFit(page) {
  return page.evaluate(() => [...document.querySelectorAll('.key.black')].every((key) => {
    const name = key.querySelector('.key-name');
    if (!name || !name.textContent) return false;
    const keyBox = key.getBoundingClientRect();
    const nameBox = name.getBoundingClientRect();
    return nameBox.width > 2
      && nameBox.left >= keyBox.left - 1
      && nameBox.right <= keyBox.right + 1
      && nameBox.top >= keyBox.top - 1
      && nameBox.bottom <= keyBox.bottom + 1;
  }));
}

async function runAxe(page) {
  const axePath = process.env.AXE_PATH || '/tmp/axe/node_modules/axe-core/axe.min.js';
  if (!existsSync(axePath)) {
    check(false, `axe-core missing at ${axePath}`);
    return [{ id: 'axe-missing' }];
  }
  await page.addScriptTag({ path: axePath });
  const result = await page.evaluate(async () => window.axe.run(document, {
    resultTypes: ['violations'],
    runOnly: { type: 'rule', values: ['color-contrast', 'nested-interactive', 'label-content-name-mismatch'] },
  }));
  return result.violations;
}

async function runBrowser(port) {
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({ headless: true });
  const root = `http://127.0.0.1:${port}/`;
  const sub = `http://127.0.0.1:${port}/learn-music-basics/`;
  const logs = [];

  async function watch(context, label) {
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') logs.push(`${label} console ${msg.text()}`);
    });
    page.on('pageerror', (error) => logs.push(`${label} pageerror ${error.message}`));
    page.on('requestfailed', (request) => {
      const errorText = request.failure()?.errorText || '';
      if (errorText === 'net::ERR_ABORTED') return;
      logs.push(`${label} request ${request.url()} ${errorText}`);
    });
    return page;
  }

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const phonePage = await watch(phone, 'phone');
  await openRoute(phonePage, root, '#/');
  await shot(phonePage, 'phone-home.png');
  await openRoute(phonePage, root, '#/keyboard');
  await phonePage.selectOption('[data-testid="highlight"]', 'scale:C:major');
  await shot(phonePage, 'phone-keyboard.png');
  await phone.close();

  const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await watch(desktop, 'root');
  await exercise(page, root, true);
  await desktop.close();

  const nested = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const subPage = await watch(nested, 'subpath');
  await exercise(subPage, sub, false);
  await openRoute(subPage, sub, '#/');
  if (await subPage.evaluate(() => document.documentElement.dataset.theme) !== 'light') {
    await subPage.locator('[data-testid="theme-toggle"]').click();
    await subPage.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  }
  const lightCopper = await subPage.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--copper').trim());
  check(lightCopper === '#9f5927', `computed light copper ${lightCopper}`);
  const axePages = [{ hash: '#/', name: 'home' }];
  for (const hash of ['#/lesson/5', '#/lesson/6', '#/keyboard']) axePages.push({ hash, name: hash });
  const axeViolations = [];
  for (const item of axePages) {
    await openRoute(subPage, sub, item.hash);
    const found = await runAxe(subPage);
    found.forEach((violation) => axeViolations.push({ page: item.name, ...violation }));
  }
  await writeFile(path.join(ARTIFACTS, 'item03-axe-light.json'), `${JSON.stringify(axeViolations, null, 2)}\n`);
  check(axeViolations.length === 0, `axe light: ${axeViolations.map((item) => `${item.page} ${item.id}`).join(', ')}`);
  await openRoute(subPage, sub, '#/');
  await shot(subPage, 'item03-light-home-1280.png');
  for (const theme of ['dark', 'light']) {
    if (await subPage.evaluate(() => document.documentElement.dataset.theme) !== theme) {
      await subPage.locator('[data-testid="theme-toggle"]').click();
      await subPage.waitForFunction((value) => document.documentElement.dataset.theme === value, theme);
    }
    for (const hash of ['#/', '#/lesson/5', '#/lesson/11', '#/keyboard', '#/ear/chords']) {
      await openRoute(subPage, sub, hash);
      check(await subPage.evaluate(() => document.documentElement.dataset.theme) === theme, `1280 ${theme} ${hash}`);
    }
  }
  await openRoute(subPage, sub, '#/');
  if (await subPage.evaluate(() => document.documentElement.dataset.theme) === 'light') {
    await subPage.locator('[data-testid="theme-toggle"]').click();
    await subPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  }
  await shot(subPage, 'subpath-home.png');
  await nested.close();

  const phoneSub = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true });
  const phoneSubPage = await watch(phoneSub, 'phone-subpath');
  await openRoute(phoneSubPage, sub, '#/');
  for (const theme of ['dark', 'light']) {
    if (await phoneSubPage.evaluate(() => document.documentElement.dataset.theme) !== theme) {
      await phoneSubPage.locator('[data-testid="theme-toggle"]').click();
      await phoneSubPage.waitForFunction((value) => document.documentElement.dataset.theme === value, theme);
    }
    await openRoute(phoneSubPage, sub, '#/');
    check(await phoneSubPage.evaluate(() => document.documentElement.dataset.theme) === theme, `390 ${theme} home`);
    await openRoute(phoneSubPage, sub, '#/keyboard');
    if (theme === 'light') await shot(phoneSubPage, 'item03-light-keyboard-390.png');
    await openRoute(phoneSubPage, sub, '#/lesson/11');
  }
  await phoneSubPage.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await openRoute(phoneSubPage, sub, '#/keyboard');
  await phoneSubPage.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  check(await labelsFit(phoneSubPage), 'black key names clip at 200% on the keyboard');
  await shot(phoneSubPage, 'item05-zoom200-390.png');
  await openRoute(phoneSubPage, sub, '#/lesson/11');
  await phoneSubPage.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  check(await labelsFit(phoneSubPage), 'black key names clip in lesson 11 at 200%');
  await shot(phoneSubPage, 'item05-zoom200-lesson11-390.png');
  await phoneSub.close();
  await browser.close();

  logs.forEach((line) => check(false, line));
  await writeFile(path.join(ARTIFACTS, 'console.log'), logs.length ? logs.join('\n') : 'console errors: 0\npage errors: 0\nfailed requests: 0\n');
}

runUnit();
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('unit checks passed');

if (unitOnly) process.exit(0);

const server = await startServer();
const port = server.address().port;
await mkdir(ARTIFACTS, { recursive: true });
try {
  await runBrowser(port);
} catch (error) {
  failures.push(error && error.stack ? error.stack : String(error));
} finally {
  server.close();
}

const report = {
  ok: failures.length === 0,
  failures,
  pagesFolder: '/',
};
await mkdir(ARTIFACTS, { recursive: true });
await writeFile(path.join(ARTIFACTS, 'test-results.json'), JSON.stringify(report, null, 2));
if (failures.length) {
  console.error(failures.join('\n\n'));
  process.exit(1);
}
console.log('browser checks passed');
