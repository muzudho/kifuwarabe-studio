export const games = {
  go: { name: '囲碁', first: '黒', second: '白', engine: 'きふわらべポリプロピレン' },
  shogi: { name: '将棋', first: '先手', second: '後手', engine: 'きふわらべメープル' },
  renju: { name: '連珠', first: '黒', second: '白', engine: 'きふわらべシリコン' },
  chess: { name: 'チェス', first: '白', second: '黒', engine: 'きふわらべブリキ' },
};

export const characters = {
  warabemochi: { name: 'わらべもち', image: 'warabemochi-portrait-v1.png', description: '合法手からランダムに選ぶ' },
  sukonbushi: { name: '酢紺ぶし', image: 'sukonbushi-portrait-v6.png', description: '１手詰めを見逃さない' },
};

export function opponentDescription(game, opponent) {
  if (opponent === 'sukonbushi' && game === 'go') return '１手で取れる石を優先する';
  if (opponent === 'sukonbushi' && game === 'renju') return '１手で五連を作れるときに勝つ';
  return characters[opponent].description;
}

export function readMatchOptions(url = new URL(location.href), defaultGame = 'go') {
  const game = url.searchParams.get('game') ?? defaultGame;
  const opponent = url.searchParams.get('opponent');
  const size = Number(url.searchParams.get('size'));
  return {
    game: Object.hasOwn(games, game) ? game : defaultGame,
    opponent: Object.hasOwn(characters, opponent) ? opponent : 'warabemochi',
    humanFirst: url.searchParams.get('side') !== 'second',
    size: [9, 13, 19].includes(size) ? size : 9,
  };
}

export function mountLobby(root, { iconBase, portraitBase, matchPath, gameIcon = key => new URL(`${key}-research-icon.png`, iconBase).href }) {
  const state = readMatchOptions();
  root.innerHTML = `<form class="practice-lobby-form">
    <fieldset><legend>ゲームを選ぶ</legend><div class="practice-game-grid"></div></fieldset>
    <fieldset><legend>対局相手を選ぶ</legend><div class="practice-character-grid"></div></fieldset>
    <fieldset class="practice-settings"><legend>対局条件</legend><div class="practice-side-grid">
      <label><input type="radio" name="side" value="first"><span data-first></span></label>
      <label><input type="radio" name="side" value="second"><span data-second></span></label>
    </div><label class="practice-board-size">盤の大きさ <select name="size"><option value="9">9路</option><option value="13">13路</option><option value="19">19路</option></select></label></fieldset>
    <button class="practice-primary" type="submit">対局をはじめる</button>
  </form>`;
  const form = root.querySelector('form');
  const gameGrid = form.querySelector('.practice-game-grid');
  const characterGrid = form.querySelector('.practice-character-grid');
  for (const [key, game] of Object.entries(games)) {
    const label = document.createElement('label');
    label.className = 'practice-game-card';
    const radio = Object.assign(document.createElement('input'), {type:'radio', name:'game', value:key, checked:key === state.game});
    const icon = Object.assign(document.createElement('img'), {src:gameIcon(key), alt:'', width:54, height:54});
    const name = Object.assign(document.createElement('span'), {textContent:game.name});
    label.append(radio, icon, name);
    gameGrid.append(label);
  }
  for (const [key, character] of Object.entries(characters)) {
    const label = document.createElement('label');
    label.className = 'practice-character-card';
    const radio = Object.assign(document.createElement('input'), {type:'radio', name:'opponent', value:key, checked:key === state.opponent});
    const image = Object.assign(document.createElement('img'), {src:new URL(character.image, portraitBase).href, alt:'', width:120, height:168});
    const text = document.createElement('div');
    const name = Object.assign(document.createElement('strong'), {textContent:character.name});
    const description = Object.assign(document.createElement('span'), {className:'practice-opponent-description'});
    description.dataset.character = key;
    text.append(name, description);
    label.append(radio, image, text);
    characterGrid.append(label);
  }
  form.elements.side.value = state.humanFirst ? 'first' : 'second';
  form.elements.size.value = String(state.size);
  function refresh() {
    const game = form.elements.game.value;
    form.querySelector('[data-first]').textContent = `自分が${games[game].first}`;
    form.querySelector('[data-second]').textContent = `自分が${games[game].second}`;
    form.querySelector('.practice-board-size').hidden = game !== 'go';
    for (const description of form.querySelectorAll('[data-character]')) description.textContent = opponentDescription(game, description.dataset.character);
  }
  form.addEventListener('change', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const params = new URLSearchParams({ opponent: form.elements.opponent.value, side: form.elements.side.value });
    if (form.elements.game.value === 'go') params.set('size', form.elements.size.value);
    location.assign(matchPath(form.elements.game.value) + '?' + params);
  });
  refresh();
}
