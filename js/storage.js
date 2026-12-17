export const STORAGE_KEY = 'nightstaff-progress-v1';

const EAR_KINDS = ['notes', 'intervals', 'chords', 'rhythm'];

function blankEar() {
  return { bestStreak: 0, correct: 0, attempts: 0, level: 1, bestPercent: 0 };
}

export function emptyProgress() {
  return {
    version: 1,
    theme: 'dark',
    lessons: {},
    ear: {
      notes: blankEar(),
      intervals: blankEar(),
      chords: blankEar(),
      rhythm: blankEar(),
    },
  };
}

function num(value, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(max, Math.round(parsed));
}

export function sanitize(raw) {
  const data = emptyProgress();
  if (!raw || typeof raw !== 'object') return data;
  if (raw.theme === 'light' || raw.theme === 'dark') data.theme = raw.theme;
  if (raw.lessons && typeof raw.lessons === 'object') {
    Object.entries(raw.lessons).forEach(([id, row]) => {
      if (!/^(?:[1-9]|1[0-4])$/.test(id) || !row || typeof row !== 'object') return;
      const best = num(row.best, 100);
      data.lessons[id] = {
        completed: best >= 50,
        best,
        last: num(row.last, 100),
        attempts: num(row.attempts, 100000),
      };
    });
  }
  if (raw.ear && typeof raw.ear === 'object') {
    EAR_KINDS.forEach((kind) => {
      const row = raw.ear[kind];
      if (!row || typeof row !== 'object') return;
      const level = num(row.level, 3);
      data.ear[kind] = {
        bestStreak: num(row.bestStreak, 100000),
        correct: num(row.correct, 1000000),
        attempts: num(row.attempts, 1000000),
        level: level >= 1 ? level : 1,
        bestPercent: num(row.bestPercent, 100),
      };
    });
  }
  return data;
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    return sanitize(JSON.parse(raw));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function recordLesson(data, id, percent) {
  const key = String(id);
  const prev = data.lessons[key] || { completed: false, best: 0, last: 0, attempts: 0 };
  prev.last = percent;
  prev.best = Math.max(prev.best || 0, percent);
  prev.completed = prev.best >= 50;
  prev.attempts += 1;
  data.lessons[key] = prev;
  return saveProgress(data);
}

export function recordEar(data, kind, { correct, streak, percent = null }) {
  const row = data.ear[kind];
  if (!row) return false;
  row.attempts += 1;
  if (correct) row.correct += 1;
  row.bestStreak = Math.max(row.bestStreak, streak);
  if (percent != null) row.bestPercent = Math.max(row.bestPercent || 0, percent);
  return saveProgress(data);
}

export function setLevel(data, kind, level) {
  if (!data.ear[kind]) return false;
  data.ear[kind].level = Math.min(3, Math.max(1, level));
  return saveProgress(data);
}

export function resetProgress(data) {
  const theme = data.theme === 'light' ? 'light' : 'dark';
  const next = emptyProgress();
  next.theme = theme;
  data.version = next.version;
  data.theme = theme;
  data.lessons = next.lessons;
  data.ear = next.ear;
  return saveProgress(data);
}
