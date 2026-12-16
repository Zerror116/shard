// Новая вкладка: поиск выбранным в настройках поисковиком (или переход по адресу)
const q = document.getElementById('q');

async function render() {
  const { settings, engines } = await shardPage.info();
  q.placeholder = `Поиск ${engines[settings.searchEngine].where} или адрес сайта`;
}

document.getElementById('search').onsubmit = (e) => {
  e.preventDefault();
  if (q.value.trim()) shardPage.go(q.value);
};
shardPage.onSettings(render);
render();
q.focus();
