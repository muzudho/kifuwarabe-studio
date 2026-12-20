import { openingRules, patterns, patternOptions } from './renju-openings.js?v=20261220-chess960';

export const games = {
  go: { name: '囲碁', first: '黒', second: '白', engine: 'きふわらべポリプロピレン' },
  shogi: { name: '将棋', first: '先手', second: '後手', engine: 'きふわらべメープル' },
  renju: { name: '連珠', first: '黒', second: '白', engine: 'きふわらべシリコン' },
  chess: { name: 'チェス', first: '白', second: '黒', engine: 'きふわらべブリキ' },
};

// URL query format version, independent of the engine and site versions.
export const PRACTICE_QUERY_VERSION = '1';

export const characters = {
  randamushi: { id: 1, name: 'らんだむし', image: 'randamushi-portrait-v1.png', description: '合法手からランダムに選ぶ' },
  tsumerandamushi: { id: 2, name: 'つめらんだむし', image: 'tsumerandamushi-portrait-v1.png', description: '合法手からランダムに選び、１手詰めを見逃さない' },
  warabemochi: { id: 3, name: 'わらべもち', image: 'warabemochi-portrait-v1.png', description: '隅の香車を守る、歩を突く、タダ捨てを避ける、駒損になる交換を避けながら駒を取る、強くなる駒は成る' },
  sukonbushi: { id: 4, name: '酢紺ぶし', image: 'sukonbushi-portrait-v6.png', description: 'わらべもちの５作戦に加え、１手詰めを見逃さない' },
};

export function availableOpponent(game, opponent) {
  return Object.hasOwn(characters, opponent);
}

export function resolveOpponent(game, opponent) {
  if (availableOpponent(game, opponent)) return opponent;
  const entry = Object.entries(characters).find(([, character]) => String(character.id) === opponent);
  return entry?.[0] ?? 'randamushi';
}

export function opponentDescription(game, opponent) {
  if (game === 'shogi') return characters[opponent].description;
  if (opponent === 'warabemochi') {
    if (game === 'go') return '狙いのない外周への着手を避ける、生き石の一目眼を埋めない';
    if (game === 'renju') return '相手の四を止める、三の先端をふさいで両端の伸びを防ぐ';
    return '相手が新しく狙った駒を、取り返せないときは逃がす';
  }
  if (opponent === 'tsumerandamushi' || opponent === 'sukonbushi') {
    const prefix = opponent === 'sukonbushi' ? '現在は' : '';
    if (game === 'go') return opponent === 'sukonbushi' ? '狙いのない外周への着手と生き石の一目眼潰しを避け、１手で取れる石を優先する' : '合法手からランダムに選び、１手で取れる石を優先する';
    if (game === 'renju') return opponent === 'sukonbushi' ? '相手の四と三を止め、１手で勝てるときは勝つ' : '合法手からランダムに選び、１手で勝てるときは勝つ';
    if (game === 'chess' && opponent === 'sukonbushi') return '相手が新しく狙った駒を、取り返せないときは逃がす。１手詰めを見逃さない';
    return `${prefix}合法手からランダムに選び、１手詰めを見逃さない`;
  }
  return characters[opponent].description;
}

export function readMatchOptions(url = new URL(location.href), defaultGame = 'go') {
  const version = url.searchParams.get('v');
  const versionSupported = version === null || version === PRACTICE_QUERY_VERSION;
  const query = versionSupported ? url.searchParams : new URLSearchParams();
  const game = query.get('game') ?? defaultGame;
  const selectedGame = Object.hasOwn(games, game) ? game : defaultGame;
  const size = Number(query.get('size'));
  const positionText = query.get('position');
  const position = positionText !== null && /^\d+$/.test(positionText) && Number(positionText) <= 959
    ? Number(positionText) : Math.floor(Math.random()*960);
  return {
    versionSupported,
    game: selectedGame,
    opponent: resolveOpponent(selectedGame, query.get('opponent')),
    humanFirst: query.get('side') !== 'second',
    size: [9, 13, 19].includes(size) ? size : 9,
    opening: Object.hasOwn(openingRules, query.get('opening')) ? query.get('opening') : 'free',
    pattern: Object.hasOwn(patterns, query.get('pattern')) ? query.get('pattern') : 'D1',
    variant: query.get('variant') === 'chess960' ? 'chess960' : 'standard',
    position,
  };
}

export function practiceUrl(url, options, { includeGame = true } = {}) {
  const result = new URL(url);
  const query = result.searchParams;
  for (const name of ['v', 'game', 'opponent', 'side', 'size', 'opening', 'pattern', 'variant', 'position']) query.delete(name);
  query.set('v', PRACTICE_QUERY_VERSION);
  if (includeGame) query.set('game', options.game);
  query.set('opponent', String(characters[options.opponent].id));
  query.set('side', options.humanFirst ? 'first' : 'second');
  if (options.game === 'go') query.set('size', String(options.size));
  if (options.game === 'renju') {
    query.set('opening', options.opening ?? 'free');
    if (options.opening === 'preset') query.set('pattern', options.pattern ?? 'D1');
  }
  if (options.game === 'chess') {
    query.set('variant', options.variant ?? 'standard');
    if (options.variant === 'chess960') query.set('position', String(options.position));
  }
  return result;
}

export function replacePracticeUrl(options, urlOptions) {
  const url = practiceUrl(new URL(location.href), options, urlOptions);
  if (url.href !== location.href) history.replaceState(history.state, '', url);
  return url;
}

export function mountLobby(root, { iconBase, portraitBase, matchPath, chess960BackRank, gameIcon = key => new URL(`${key}-research-icon.png`, iconBase).href }) {
  const state = readMatchOptions();
  root.innerHTML = `${state.versionSupported ? '' : '<p role="status" class="practice-status">このURLの設定形式は未対応なので、初期設定を表示しています。</p>'}<form class="practice-lobby-form">
    <fieldset><legend>ゲームを選ぶ</legend><div class="practice-game-grid"></div></fieldset>
    <fieldset><legend>対局相手を選ぶ</legend><div class="practice-character-grid"></div></fieldset>
    <fieldset class="practice-settings"><legend>対局条件</legend>
    <label class="practice-board-size" data-opening-settings>開局規定 <select name="opening">${Object.entries(openingRules).map(([id,label]) => `<option value="${id}">${label}</option>`).join('')}</select></label>
    <div data-pattern-settings hidden>${patternOptions()}</div>
    <label class="practice-board-size" data-variant-settings hidden>対局ルール <select name="variant"><option value="standard">通常のチェス</option><option value="chess960">チェス960（フィッシャーランダム）</option></select></label>
    <div class="practice-chess960-settings" data-position-settings hidden>
      <div><label>初期配置番号 <input name="position" type="number" min="0" max="959" step="1" required></label>
        <button type="button" data-shuffle-position>シャッフル</button></div>
      <div class="practice-chess960-preview" data-chess960-preview aria-label="初期配置"></div>
    </div>
    <div class="practice-side-grid">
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
    label.dataset.opponentCard = key;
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
  form.elements.opening.value = state.opening;
  form.elements.pattern.value = state.pattern;
  form.elements.variant.value = state.variant;
  form.elements.position.value = String(state.position);
  const positionInput = form.elements.position;
  const readPosition = () => {
    const number = positionInput.valueAsNumber;
    if (Number.isInteger(number) && number >= 0 && number <= 959) state.position = number;
    return state.position;
  };
  function selectedOptions() {
    return {
      game: form.elements.game.value,
      opponent: form.elements.opponent.value,
      humanFirst: form.elements.side.value === 'first',
      size: Number(form.elements.size.value),
      opening: form.elements.opening.value,
      pattern: form.elements.pattern.value,
      variant: form.elements.variant.value,
      position: readPosition(),
    };
  }
  function refresh() {
    const game = form.elements.game.value;
    for (const card of form.querySelectorAll('[data-opponent-card]')) {
      const available = availableOpponent(game, card.dataset.opponentCard);
      card.hidden = !available;
      card.querySelector('input').disabled = !available;
    }
    if (!availableOpponent(game, form.elements.opponent.value)) form.elements.opponent.value = resolveOpponent(game, form.elements.opponent.value);
    const renju = game === 'renju';
    const chess = game === 'chess';
    const chess960 = chess && form.elements.variant.value === 'chess960';
    form.querySelector('[data-variant-settings]').hidden = !chess;
    form.querySelector('[data-position-settings]').hidden = !chess960;
    positionInput.disabled = !chess960;
    if (chess960) {
      const rank = chess960BackRank(readPosition());
      const pieces = {K:'♚',Q:'♛',R:'♜',B:'♝',N:'♞',P:'♟'};
      const preview = form.querySelector('[data-chess960-preview]');
      const layout = rank.toLowerCase() + 'pppppppp' + '.'.repeat(32) + 'PPPPPPPP' + rank;
      preview.replaceChildren(...[...layout].map((piece,index) => {
        const cell = document.createElement('span');
        cell.className = `practice-chess960-square ${(Math.floor(index/8)+index%8)%2?'dark':'light'}`;
        cell.setAttribute('aria-hidden','true');
        if (piece !== '.') {
          cell.textContent = pieces[piece.toUpperCase()];
          if (piece === piece.toUpperCase()) cell.classList.add('white');
        }
        return cell;
      }));
      preview.setAttribute('aria-label',`配置番号 ${state.position}、白の第1段 ${rank}`);
    }
    const taraguchi = renju && form.elements.opening.value === 'taraguchi10';
    form.querySelector('[data-opening-settings]').hidden = !renju;
    form.querySelector('[data-pattern-settings]').hidden = !renju || form.elements.opening.value !== 'preset';
    form.querySelector('[data-first]').textContent = taraguchi ? '自分が仮先（最初は黒）' : `自分が${games[game].first}`;
    form.querySelector('[data-second]').textContent = taraguchi ? '自分が仮後（最初は白）' : `自分が${games[game].second}`;
    form.elements.size.closest('label').hidden = game !== 'go';
    for (const description of form.querySelectorAll('[data-character]')) description.textContent = opponentDescription(game, description.dataset.character);
    const url = replacePracticeUrl(selectedOptions());
    for (const link of document.querySelectorAll('[data-site-navigation] a[aria-label="対局ロビー"]')) link.href = url.href;
  }
  form.addEventListener('change', refresh);
  positionInput.addEventListener('input', () => { if (positionInput.validity.valid) refresh(); });
  form.querySelector('[data-shuffle-position]').addEventListener('click', () => {
    positionInput.value = String((readPosition()+1+Math.floor(Math.random()*959))%960);
    refresh();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const options = selectedOptions();
    const target = practiceUrl(new URL(matchPath(options.game), location.href), options, { includeGame: false });
    location.assign(target.href);
  });
  refresh();
}
