import { games, characters, opponentDescription, readMatchOptions } from './lobby.js';

class EngineClient {
  constructor(workerUrl) {
    this.worker = new Worker(workerUrl, { type: 'module' });
    this.requests = new Map();
    this.sequence = 0;
    this.worker.addEventListener('message', ({data}) => {
      const request = this.requests.get(data.id);
      if (!request) return;
      this.requests.delete(data.id);
      clearTimeout(request.timer);
      if (data.error) request.reject(new Error(data.error));
      else request.resolve(data.state);
    });
    this.worker.addEventListener('error', event => this.fail(new Error(event.message || '思考エンジンを起動できませんでした。')));
  }
  fail(error) {
    for (const request of this.requests.values()) { clearTimeout(request.timer); request.reject(error); }
    this.requests.clear();
  }
  call(command, ...args) {
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.requests.delete(id);
        reject(new Error('思考エンジンの応答がタイムアウトしました。'));
      }, 60000);
      this.requests.set(id, { resolve, reject, timer });
      this.worker.postMessage({ id, command, args });
    });
  }
  close() { this.worker.terminate(); this.fail(new Error('対局を終了しました。')); }
}

const shogiDrops = { HI:'飛車', KA:'角', KI:'金', GI:'銀', KE:'桂馬', KY:'香車', FU:'歩' };
const chessPromotions = { Q:'クイーン', R:'ルーク', B:'ビショップ', N:'ナイト' };

function text(node, value) { node.textContent = value; }

export async function mountPracticeMatch(root, { game, studioBase, portraitBase, lobbyUrl, workerUrl = new URL('./worker.js', import.meta.url), gameOptions }) {
  const options = readMatchOptions(new URL(location.href), game);
  options.game = game;
  const playerSide = options.humanFirst ? games[game].first : games[game].second;
  const opponent = characters[options.opponent];
  root.innerHTML = `<div class="practice-match-layout">
    <section class="practice-board-panel" aria-label="対局盤">
      <div class="practice-board" data-board></div>
      <div class="practice-promotion" data-choices hidden></div>
      <div class="practice-drops" data-drops hidden></div>
      <div class="practice-controls"><button type="button" data-pass hidden>パス</button><button type="button" data-resign disabled>投了</button><button type="button" data-restart>もう一局</button></div>
    </section>
    <section class="practice-match-sidebar" aria-label="対局の情報">
      <div class="practice-player"><img alt="" width="120" height="168" data-portrait><div><span>対局相手</span><h2 data-opponent></h2><p data-ability></p><small data-engine></small></div></div>
      <div class="practice-player practice-human"><div><span>あなた</span><h2 data-side></h2></div></div>
      <p class="practice-status" role="status" aria-live="polite" data-status>思考エンジンを準備しています…</p>
      <p class="practice-error" role="alert" data-error hidden></p>
      <p class="practice-rules" data-rules></p>
      <div class="practice-actions"><button type="button" data-download disabled>棋譜を保存</button><a data-lobby>ロビーへ</a></div>
    </section>
  </div>`;
  const get = name => root.querySelector(`[data-${name}]`);
  const { mountCommentaryBoard, ensureCommentaryBoardStyles } = await import(new URL('shared/commentary-board.js', studioBase).href);
  ensureCommentaryBoardStyles();
  if (game === 'shogi') {
    const href = new URL('shogi/shogi-boards.css', studioBase).href;
    if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) {
      const style = Object.assign(document.createElement('link'), { rel:'stylesheet', href });
      document.head.append(style);
    }
  }
  const config = gameOptions ?? (await import(new URL(`${game}/config.js`, studioBase).href)).gameOptions;
  get('portrait').src = new URL(opponent.image, portraitBase).href;
  get('portrait').alt = opponent.name;
  text(get('opponent'), opponent.name);
  text(get('ability'), opponentDescription(game, options.opponent));
  text(get('engine'), games[game].engine);
  text(get('side'), playerSide);
  get('lobby').href = lobbyUrl + '?game=' + game;
  const rules = {
    go: `${options.size}路・中国式面積計算・コミ7。二連続パスで終局。死石は盤上で取り切るルールです。`,
    shogi: '平手。駒を選んでから行き先を選びます。持ち駒も打てます。',
    renju: '15路・黒の初手は中央。黒は禁手あり、白は五連以上で勝ち。',
    chess: '通常のチェス。３回同一局面や50手ルールは自動で引き分けにします。',
  };
  text(get('rules'), rules[game]);
  const pieces = game === 'chess' || game === 'shogi';
  const icons = game === 'shogi' && config.pieceStyle.initialIcons(new URL(location.href));
  let client, state, record, board, selected, drop, busy = true, generation = 0;
  const fileSuffix = { go:'sgf', renju:'sgf', shogi:'csa', chess:'pgn' };

  function legal() { return state?.humanTurn && !busy && !state.result ? state.legal : []; }
  function clearSelection() { selected = undefined; drop = undefined; get('choices').hidden = true; }
  function refreshSelection() {
    const moves = legal();
    const destinations = new Set(moves.filter(move => pieces ? (drop ? move.drop === drop : selected !== undefined && move.from === selected) : false).map(move => move.to));
    for (const [index, cell] of board.cells.entries()) {
      cell.classList.toggle('practice-legal-target', destinations.has(index));
      cell.classList.toggle('practice-selected-source', index === selected);
    }
    board.selectPoint(selected);
    const drops = [...new Set(moves.map(move => move.drop).filter(Boolean))];
    get('drops').hidden = !drops.length;
    get('drops').replaceChildren(...drops.map(code => {
      const button = Object.assign(document.createElement('button'), { type:'button', textContent: shogiDrops[code] ?? code });
      button.setAttribute('aria-pressed', String(drop === code));
      button.addEventListener('click', () => chooseDrop(code));
      return button;
    }));
    for (const tray of board.frame.querySelectorAll('.commentary-hand')) {
      const expected = options.humanFirst ? 'black' : 'white';
      const slots = tray.querySelectorAll('.commentary-hand-slot');
      for (const [index, slot] of slots.entries()) {
        const code = record.handOrder?.[index];
        const available = tray.dataset.side === expected && drops.includes(code);
        slot.classList.toggle('practice-hand-available', available);
        slot.classList.toggle('practice-hand-selected', available && drop === code);
        if (available) {
          slot.tabIndex = 0;
          slot.setAttribute('role','button');
          slot.setAttribute('aria-label', `${shogiDrops[code]}を打つ`);
          slot.onclick = () => chooseDrop(code);
          slot.onkeydown = event => { if(event.key==='Enter'||event.key===' '){event.preventDefault();chooseDrop(code);} };
        } else {
          slot.removeAttribute('tabindex'); slot.removeAttribute('role'); slot.removeAttribute('aria-label'); slot.onclick = null; slot.onkeydown = null;
        }
      }
    }
    get('pass').hidden = pieces || !moves.some(move => move.id === 'pass');
    get('resign').disabled = !moves.length || !!state?.result;
  }
  function chooseDrop(code) { selected = undefined; drop = code; get('choices').hidden = true; refreshSelection(); }
  function choose(point) {
    const moves = legal();
    if (!moves.length) return;
    if (!pieces) {
      const move = moves.find(move => move.to === point);
      if (move) void apply(move);
      else text(get('status'), 'そこには打てません。別の交点を選んでください。');
      return;
    }
    const choices = moves.filter(move => move.to === point && (drop ? move.drop === drop : selected !== undefined && move.from === selected));
    if (choices.length === 1) { void apply(choices[0]); return; }
    if (choices.length > 1) {
      get('choices').hidden = false;
      get('choices').replaceChildren(...choices.map(move => {
        const label = game === 'shogi' ? move.promotion || '成らない' : chessPromotions[move.promotion] ?? move.promotion;
        const button = Object.assign(document.createElement('button'), { type:'button', textContent:label });
        button.addEventListener('click', () => void apply(move));
        return button;
      }));
      text(get('status'), '駒の成り方を選んでください。');
      return;
    }
    drop = undefined;
    get('choices').hidden = true;
    selected = moves.some(move => move.from === point) ? point : undefined;
    text(get('status'), selected === undefined ? '動かせる駒を選んでください。' : '移動先を選んでください。');
    refreshSelection();
  }
  function display(next, animate = true) {
    state = next;
    const decoded = config.parseRecord(next.record);
    if (!record) {
      record = decoded;
      board = mountCommentaryBoard(get('board'), record, { icons, pieceStyle: config.pieceStyle, onPick: choose });
    } else {
      record.frames.splice(0, record.frames.length, ...decoded.frames);
      record.outcome = decoded.outcome;
    }
    board.show(record.frames.length - 1, undefined, { animate });
    clearSelection();
    refreshSelection();
    get('download').disabled = false;
    text(get('status'), state.result ?? (state.humanTurn ? `${state.turnName}番です。あなたの着手をどうぞ。` : `${opponent.name}が考えています…`));
  }
  function report(error) {
    get('error').hidden = false;
    text(get('error'), error.message || String(error));
    text(get('status'), '対局を続けられません。もう一局から再開できます。');
    busy = true;
    if (board) refreshSelection();
  }
  async function thinkIfNeeded(token) {
    if (state.result || state.humanTurn) { busy = false; refreshSelection(); return; }
    busy = true;
    refreshSelection();
    await new Promise(resolve => setTimeout(resolve, 320));
    if (token !== generation) return;
    const next = await client.call('think');
    if (token !== generation) return;
    busy = false;
    display(next);
  }
  async function apply(move) {
    if (!legal().some(candidate => candidate.id === move.id)) return;
    const token = generation;
    busy = true;
    clearSelection();
    refreshSelection();
    try {
      const next = await client.call('play', move.id);
      if (token !== generation) return;
      display(next);
      await thinkIfNeeded(token);
    } catch(error) { if (token === generation) report(error); }
  }
  async function start() {
    const token = ++generation;
    client?.close();
    state = record = board = undefined;
    get('board').replaceChildren();
    get('error').hidden = true;
    get('download').disabled = get('resign').disabled = true;
    get('pass').hidden = get('drops').hidden = get('choices').hidden = true;
    text(get('status'), '思考エンジンを準備しています…');
    busy = true;
    try {
      client = new EngineClient(workerUrl);
      const next = await client.call('start', game, options.opponent, options.humanFirst, options.size);
      if (token !== generation) return;
      display(next, false);
      await thinkIfNeeded(token);
    } catch(error) { if (token === generation) report(error); }
  }
  get('pass').addEventListener('click', () => { const move = legal().find(move => move.id === 'pass'); if (move) void apply(move); });
  get('resign').addEventListener('click', async () => {
    if (!legal().length) return;
    const token = generation;
    busy = true;
    refreshSelection();
    try { const next = await client.call('resign'); if (token === generation) display(next, false); }
    catch(error) { if (token === generation) report(error); }
  });
  get('restart').addEventListener('click', () => void start());
  get('download').addEventListener('click', () => {
    if (!state?.record) return;
    const url = URL.createObjectURL(new Blob([state.record], { type:'text/plain;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href:url, download:`practice-${game}.${fileSuffix[game]}` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  await start();
}
