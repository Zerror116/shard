const $ = (id) => document.getElementById(id);
const address = $('address');
let editingAddress = false;

$('new-tab').onclick = () => shard.newTab();
$('back').onclick = () => shard.back();
$('forward').onclick = () => shard.forward();
$('reload').onclick = () => shard.reload();
$('menu-btn').onclick = () => shard.openMenu();

$('address-form').onsubmit = (e) => {
  e.preventDefault();
  if (address.value.trim()) shard.go(address.value);
  address.blur();
};
address.onfocus = () => { editingAddress = true; address.select(); };
address.onblur = () => { editingAddress = false; };
shard.onFocusAddress(() => address.focus());

shard.onTabs(({ tabs, activeId }) => {
  const box = $('tabs');
  box.replaceChildren();
  for (const t of tabs) {
    const el = document.createElement('div');
    el.className = 'tab' + (t.id === activeId ? ' active' : '') + (t.loading ? ' loading' : '') + (t.sleeping ? ' sleeping' : '');
    el.title = t.sleeping ? t.title + ' — спит, нажми, чтобы открыть' : t.title;
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = t.title;
    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.onclick = (e) => { e.stopPropagation(); shard.closeTab(t.id); };
    el.onclick = () => shard.activateTab(t.id);
    el.onauxclick = (e) => { if (e.button === 1) shard.closeTab(t.id); }; // средняя кнопка мыши
    el.append(title, close);
    box.append(el);

    if (t.id === activeId) {
      if (!editingAddress) address.value = t.url;
      $('back').disabled = !t.canBack;
      $('forward').disabled = !t.canForward;
    }
  }
});

shard.onButtons((buttons) => {
  const box = $('module-buttons');
  box.replaceChildren();
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.textContent = b.label;
    btn.title = b.name;
    btn.onclick = () => shard.runButton(b.id);
    box.append(btn);
  }
});

const updateBtn = $('update-status');
updateBtn.onclick = () => { if (updateBtn.classList.contains('ready')) shard.installUpdate(); };
shard.onUpdateStatus(({ text, ready }) => {
  updateBtn.textContent = text;
  updateBtn.hidden = !text;
  updateBtn.classList.toggle('ready', !!ready);
});
