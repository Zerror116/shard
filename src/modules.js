// Модули («осколки») Shard.
// Каждый модуль — папка в <данные приложения>/modules/<id>/:
//   module.json — { name, enabled, matches: ["*://*.youtube.com/*"], buttonLabel }
//   page.js     — запускается на страницах, адрес которых подходит под matches
//   button.js   — запускается на текущей странице по нажатию кнопки на панели
const fs = require('fs');
const path = require('path');

let root = null;

function dir() {
  return root;
}

function init(userData) {
  root = path.join(userData, 'modules');
  const firstRun = !fs.existsSync(root);
  fs.mkdirSync(root, { recursive: true });
  if (firstRun) seedExamples();
}

function read(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
}

function list() {
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const folder = path.join(root, d.name);
      let meta = {};
      try { meta = JSON.parse(read(path.join(folder, 'module.json')) || '{}'); } catch { /* битый json — пропускаем поля */ }
      return {
        id: d.name,
        name: meta.name || d.name,
        enabled: meta.enabled !== false,
        matches: Array.isArray(meta.matches) ? meta.matches : [],
        buttonLabel: meta.buttonLabel || '',
        pageScript: read(path.join(folder, 'page.js')),
        buttonScript: read(path.join(folder, 'button.js')),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function slug(name) {
  const base = name.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '-').replace(/^-|-$/g, '') || 'module';
  let id = base;
  for (let i = 2; fs.existsSync(path.join(root, id)); i++) id = `${base}-${i}`;
  return id;
}

function save(mod) {
  const id = mod.id || slug(mod.name || 'module');
  const folder = path.join(root, id);
  fs.mkdirSync(folder, { recursive: true });
  const meta = {
    name: mod.name || id,
    enabled: mod.enabled !== false,
    matches: (mod.matches || []).map((m) => m.trim()).filter(Boolean),
    buttonLabel: (mod.buttonLabel || '').trim(),
  };
  fs.writeFileSync(path.join(folder, 'module.json'), JSON.stringify(meta, null, 2));
  fs.writeFileSync(path.join(folder, 'page.js'), mod.pageScript || '');
  fs.writeFileSync(path.join(folder, 'button.js'), mod.buttonScript || '');
  return { ...meta, id, pageScript: mod.pageScript || '', buttonScript: mod.buttonScript || '' };
}

function remove(id) {
  if (!id || id.includes('..') || id.includes('/') || id.includes('\\')) return;
  fs.rmSync(path.join(root, id), { recursive: true, force: true });
}

// "*://*.youtube.com/*" -> регулярка. "*" или "<all_urls>" — все страницы.
function matches(url, patterns) {
  if (!/^https?:|^file:/.test(url)) return false;
  return patterns.some((p) => {
    if (p === '*' || p === '<all_urls>') return true;
    const re = new RegExp('^' + p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    return re.test(url);
  });
}

// Оборачиваем скрипт, чтобы ошибка модуля не ломала страницу и было видно, чей он
function wrap(mod, code) {
  return `(async () => { try {\n${code}\n} catch (e) { console.error('[Shard модуль "${mod.name.replace(/["\\]/g, '')}"]', e); } })();`;
}

function injectPageScripts(wc) {
  const url = wc.getURL();
  for (const mod of list()) {
    if (mod.enabled && mod.pageScript.trim() && matches(url, mod.matches)) {
      wc.executeJavaScript(wrap(mod, mod.pageScript)).catch(() => {});
    }
  }
}

function buttons() {
  return list().filter((m) => m.enabled && m.buttonLabel && m.buttonScript.trim()).map((m) => ({ id: m.id, label: m.buttonLabel, name: m.name }));
}

function runButton(id, wc) {
  const mod = list().find((m) => m.id === id);
  if (mod) wc.executeJavaScript(wrap(mod, mod.buttonScript)).catch(() => {});
}

function seedExamples() {
  save({
    id: 'dark-mode',
    name: 'Тёмный режим',
    enabled: true,
    matches: [],
    buttonLabel: '🌙',
    pageScript: '',
    buttonScript: `// Кнопка на панели: включает/выключает тёмный режим на текущей странице
const id = 'shard-dark-mode';
const old = document.getElementById(id);
if (old) {
  old.remove();
} else {
  const style = document.createElement('style');
  style.id = id;
  style.textContent = 'html { filter: invert(0.9) hue-rotate(180deg); } img, video, picture, canvas { filter: invert(1) hue-rotate(180deg); }';
  document.head.appendChild(style);
}
`,
  });
  save({
    id: 'hello-example',
    name: 'Пример: метка на странице',
    enabled: false,
    matches: ['*://*.google.com/*'],
    buttonLabel: '',
    pageScript: `// Скрипт страницы: запускается сам на сайтах из списка «Где работает».
// Этот пример выключен — включи его в редакторе модулей и открой google.com
const tag = document.createElement('div');
tag.textContent = 'Shard: модуль работает ✓';
tag.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:999999;background:#7c5cff;color:#fff;padding:8px 12px;border-radius:8px;font:14px sans-serif';
document.body.appendChild(tag);
setTimeout(() => tag.remove(), 4000);
`,
    buttonScript: '',
  });
}

module.exports = { init, dir, list, save, remove, injectPageScripts, buttons, runButton, matches };
