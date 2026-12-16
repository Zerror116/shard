// Страница настроек Shard (shard://settings). Всё сохраняется сразу.
const $ = (sel) => document.querySelector(sel);
const COLORS = [
  ['#7c5cff', 'Фиолетовый'],
  ['#fa1e4e', 'Красный'],
  ['#ff4fd8', 'Розовый'],
  ['#3d8bff', 'Синий'],
  ['#00c9a7', 'Бирюзовый'],
  ['#ff8a1f', 'Оранжевый'],
];
let info = null; // { settings, engines, version, totalRamGb }

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

const gb = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' ГБ';

async function save(patch) {
  info.settings = await shardPage.setSettings(patch);
  render();
}

function render() {
  const s = info.settings;
  $('#version').textContent = 'Shard ' + info.version;

  // Поисковик
  const engines = $('#engines');
  engines.replaceChildren();
  for (const [id, e] of Object.entries(info.engines)) {
    const b = el('button', 'tile' + (s.searchEngine === id ? ' on' : ''));
    b.append(el('span', 'mark', e.name[0]), el('span', '', e.name));
    b.onclick = () => save({ searchEngine: id });
    engines.append(b);
  }

  // Новая вкладка и запуск
  for (const r of document.querySelectorAll('input[name=start]')) r.checked = r.value === s.startPage;
  const url = $('#custom-url');
  if (document.activeElement !== url) url.value = s.customUrl;
  url.disabled = s.startPage !== 'custom';

  // Цвет акцента
  const box = $('#swatches');
  box.replaceChildren();
  let preset = false;
  for (const [color, name] of COLORS) {
    const b = el('button', 'swatch' + (s.accent === color ? ' on' : ''));
    b.style.background = color;
    b.title = name;
    b.onclick = () => save({ accent: color });
    box.append(b);
    preset ||= s.accent === color;
  }
  const custom = el('label', 'swatch custom' + (preset ? '' : ' on'));
  custom.title = 'Свой цвет';
  const picker = el('input');
  picker.type = 'color';
  picker.value = s.accent;
  picker.oninput = () => document.documentElement.style.setProperty('--accent', picker.value); // предпросмотр
  picker.onchange = () => save({ accent: picker.value });
  custom.append(picker);
  box.append(custom);

  // Память
  $('#mem-on').checked = s.memory.enabled;
  const limit = $('#mem-limit');
  limit.max = Math.max(2, Math.min(32, Math.floor(info.totalRamGb)));
  if (document.activeElement !== limit) limit.value = s.memory.limitGb;
  $('#mem-value').textContent = gb(Number(limit.value));
  updateMemory();
}

// Основные
for (const r of document.querySelectorAll('input[name=start]')) r.onchange = () => save({ startPage: r.value });
$('#custom-url').onchange = (e) => save({ customUrl: e.target.value });

// Модули
async function renderModules() {
  const list = $('#module-list');
  const mods = await shardPage.modules();
  list.replaceChildren();
  if (!mods.length) list.append(el('div', 'empty', 'Модулей пока нет — создай первый в редакторе.'));
  for (const m of mods) {
    const row = el('div', 'module' + (m.enabled ? '' : ' off'));
    const infoBox = el('div', 'info');
    const where = [];
    if (m.buttonLabel) where.push('кнопка на панели');
    if (m.matches.length) where.push(m.matches.some((p) => p === '*' || p === '<all_urls>') ? 'на всех сайтах' : 'сайты: ' + m.matches.join(', '));
    infoBox.append(el('div', 'name', m.name), el('div', 'where', where.join(' · ') || 'ничего не делает — пустой'));
    const sw = el('label', 'switch');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = m.enabled;
    input.onchange = async () => { await shardPage.toggleModule(m.id, input.checked); renderModules(); };
    sw.append(input, el('span'));
    row.append(el('div', 'icon', m.buttonLabel || '🧩'), infoBox, sw);
    list.append(row);
  }
}
$('#open-editor').onclick = () => shardPage.openEditor();
$('#open-folder').onclick = () => shardPage.openModulesFolder();

// Память
$('#mem-on').onchange = (e) => save({ memory: { enabled: e.target.checked } });
$('#mem-limit').oninput = (e) => { $('#mem-value').textContent = gb(Number(e.target.value)); };
$('#mem-limit').onchange = (e) => save({ memory: { limitGb: Number(e.target.value) } });

let memTimer = null;
async function updateMemory() {
  clearTimeout(memTimer);
  const m = await shardPage.memory();
  const s = info.settings.memory;
  const scale = Math.max(m.usedGb, s.limitGb) * 1.25; // шкала с запасом, чтобы было видно и лимит, и занятое
  $('#mem-fill').style.width = (m.usedGb / scale) * 100 + '%';
  $('#mem-fill').classList.toggle('over', s.enabled && m.usedGb > s.limitGb);
  $('#mem-mark').style.left = (s.limitGb / scale) * 100 + '%';
  $('#mem-mark').hidden = !s.enabled;
  let text = `Сейчас Shard занимает ${gb(m.usedGb)}`;
  text += s.enabled ? ` из ${gb(s.limitGb)}` : ' · ограничение выключено';
  if (m.sleeping) text += ` · спят вкладок: ${m.sleeping}`;
  $('#mem-text').textContent = text;
  memTimer = setTimeout(updateMemory, 2000);
}

// Данные: первое нажатие спрашивает, второе — очищает
const clearBtn = $('#clear');
let armTimer = null;
function disarm() {
  clearTimeout(armTimer);
  clearBtn.classList.remove('armed');
  clearBtn.textContent = 'Очистить';
}
clearBtn.onclick = async () => {
  const what = { cookies: $('#clear-cookies').checked, cache: $('#clear-cache').checked };
  const status = $('#clear-status');
  if (!what.cookies && !what.cache) { status.textContent = 'Отметь, что очистить'; return; }
  if (!clearBtn.classList.contains('armed')) {
    clearBtn.classList.add('armed');
    clearBtn.textContent = 'Точно? Нажми ещё раз';
    status.textContent = '';
    armTimer = setTimeout(disarm, 4000);
    return;
  }
  disarm();
  clearBtn.disabled = true;
  status.textContent = 'Очищаю…';
  await shardPage.clearData(what);
  clearBtn.disabled = false;
  status.textContent = 'Готово ✓';
};

// Подсветка раздела слева при прокрутке
const links = [...document.querySelectorAll('nav a')];
const observer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    for (const a of links) a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id);
  }
}, { root: $('main'), rootMargin: '0px 0px -70% 0px' });
document.querySelectorAll('section').forEach((s) => observer.observe(s));
links[0].classList.add('active');

shardPage.onSettings((s) => { if (info) { info.settings = s; render(); } });
shardPage.info().then((i) => { info = i; render(); });
renderModules();
