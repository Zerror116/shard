// Настройки Shard: <данные приложения>/settings.json.
const fs = require('fs');
const path = require('path');

const ENGINES = {
  google: { name: 'Google', where: 'в Google', search: 'https://www.google.com/search?q=' },
  yandex: { name: 'Яндекс', where: 'в Яндексе', search: 'https://ya.ru/search/?text=' },
};

const DEFAULTS = {
  searchEngine: 'google',
  startPage: 'newtab', // newtab — страница Shard с поиском, custom — свой адрес
  customUrl: '',
  accent: '#7c5cff',
  memory: { enabled: false, limitGb: 4 },
};

let file = null;
let current = structuredClone(DEFAULTS);
const listeners = [];

function init(userData) {
  file = path.join(userData, 'settings.json');
  try {
    current = clean({ ...DEFAULTS, ...JSON.parse(fs.readFileSync(file, 'utf8')) });
  } catch {
    current = structuredClone(DEFAULTS); // файла нет или он битый — берём настройки по умолчанию
  }
}

// Только допустимые значения: настройки приходят со страницы, доверять им нельзя
function clean(s) {
  const out = structuredClone(DEFAULTS);
  if (ENGINES[s.searchEngine]) out.searchEngine = s.searchEngine;
  if (s.startPage === 'newtab' || s.startPage === 'custom') out.startPage = s.startPage;
  if (typeof s.customUrl === 'string') out.customUrl = s.customUrl.trim().slice(0, 2000);
  if (typeof s.accent === 'string' && /^#[0-9a-f]{6}$/i.test(s.accent)) out.accent = s.accent.toLowerCase();
  const m = s.memory || {};
  out.memory.enabled = m.enabled === true;
  const gb = Number(m.limitGb);
  if (Number.isFinite(gb)) out.memory.limitGb = Math.min(64, Math.max(0.5, Math.round(gb * 2) / 2));
  return out;
}

function get() {
  return structuredClone(current);
}

function set(patch) {
  const next = { ...current, ...patch };
  if (patch.memory) next.memory = { ...current.memory, ...patch.memory };
  current = clean(next);
  fs.writeFileSync(file, JSON.stringify(current, null, 2));
  for (const fn of listeners) fn(get());
  return get();
}

function onChange(fn) {
  listeners.push(fn);
}

module.exports = { ENGINES, init, get, set, onChange };
