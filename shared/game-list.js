const games = [['chess', 'チェス'], ['go', '囲碁'], ['renju', '連珠'], ['shogi', '将棋']];
const list = document.getElementById('games');
const entries = await Promise.all(games.map(async ([game, label]) => {
  const page = new URL('./' + game + '/index.html', document.baseURI);
  const response = await fetch(page, { method: 'HEAD' }).catch(() => null);
  if (!response?.ok) return null;
  const link = document.createElement('a');
  link.href = new URL('./?mode=editor', page).href;
  link.textContent = label;
  const item = document.createElement('li');
  item.append(link);
  return item;
}));
list.append(...entries.filter(Boolean));
