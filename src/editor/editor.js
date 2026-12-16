const $ = (id) => document.getElementById(id);
let modules = [];
let current = null; // редактируемый модуль (null id = новый)

async function refresh(selectId) {
  modules = await shardModules.list();
  const ul = $('list');
  ul.replaceChildren();
  for (const m of modules) {
    const li = document.createElement('li');
    li.className = (m.enabled ? '' : 'off') + (current && m.id === current.id ? ' active' : '');
    li.textContent = m.name;
    if (m.buttonLabel) {
      const s = document.createElement('span');
      s.textContent = m.buttonLabel;
      li.append(s);
    }
    li.dataset.id = m.id;
    li.onclick = () => open(m);
    ul.append(li);
  }
  if (selectId) open(modules.find((m) => m.id === selectId));
}

function open(m) {
  current = m;
  $('empty').hidden = true;
  $('form').hidden = false;
  $('name').value = m.name;
  $('enabled').checked = m.enabled;
  $('matches').value = m.matches.join('\n');
  $('pageScript').value = m.pageScript;
  $('buttonLabel').value = m.buttonLabel;
  $('buttonScript').value = m.buttonScript;
  $('delete').hidden = !m.id;
  $('status').textContent = '';
  for (const li of $('list').children) li.classList.toggle('active', li.dataset.id === m.id);
}

async function save() {
  if (!$('name').value.trim()) return $('name').focus();
  const saved = await shardModules.save({
    id: current.id,
    name: $('name').value.trim(),
    enabled: $('enabled').checked,
    matches: $('matches').value.split('\n'),
    pageScript: $('pageScript').value,
    buttonLabel: $('buttonLabel').value,
    buttonScript: $('buttonScript').value,
  });
  current = saved;
  await refresh(saved.id);
  $('status').textContent = 'Сохранено ✓';
}

$('form').onsubmit = (e) => { e.preventDefault(); save(); };
$('save-reload').onclick = async () => { await save(); shardModules.reloadTab(); };
$('add').onclick = () => open({ id: null, name: 'Новый модуль', enabled: true, matches: [], pageScript: '', buttonLabel: '', buttonScript: '' });
$('folder').onclick = () => shardModules.openFolder();
$('delete').onclick = async () => {
  if (!current?.id || !confirm(`Удалить модуль «${current.name}»?`)) return;
  await shardModules.remove(current.id);
  current = null;
  $('form').hidden = true;
  $('empty').hidden = false;
  refresh();
};

// Tab в редакторе кода вставляет отступ, Ctrl+S сохраняет
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('form').hidden) {
    e.preventDefault();
    save();
  }
  if (e.key === 'Tab' && e.target.classList?.contains('code')) {
    e.preventDefault();
    const t = e.target;
    t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end');
  }
});

refresh();
