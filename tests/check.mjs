import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lessons } from '../js/lessons.js';
import { assertFacts, assertQuestion, gradeQuiz, gradeRhythm, scaleNameList } from '../js/theory.js';
import { demoNames } from '../js/demos.js';
import { makeChallenge, RHYTHM_BANK } from '../js/challenges.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTIFACTS = '/opt/cursor/artifacts';
const unitOnly = process.argv.includes('--unit-only');

const failures = [];
function check(cond, message) {
  if (!cond) failures.push(message);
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
  await page.locator(`[data-testid="ear-choice"][data-value="${intervalName}"]`).click();
  await page.waitForSelector('.feedback.is-good');
  if (shots) await shot(page, 'ear-intervals.png');

  await openRoute(page, base, '#/ear/chords');
  await page.locator('[data-testid="ear-start"]').click();
  await page.waitForSelector('[data-testid="ear-choice"]');
  const quality = await page.evaluate(() => window.nightstaff.getChallenge().quality);
  await page.locator(`[data-testid="ear-choice"][data-value="${quality}"]`).click();
  await page.waitForSelector('.feedback.is-good');
  if (shots) await shot(page, 'ear-chords.png');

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
  if (await subPage.evaluate(() => document.documentElement.dataset.theme) === 'light') {
    await subPage.locator('[data-testid="theme-toggle"]').click();
    await subPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  }
  await shot(subPage, 'subpath-home.png');
  await nested.close();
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
