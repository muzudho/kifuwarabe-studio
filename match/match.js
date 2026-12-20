import { games, characters, opponentDescription, readMatchOptions, practiceUrl, replacePracticeUrl } from './lobby.js?v=20261220-chess960';

import { openingRules, patternLabel } from './renju-openings.js?v=20261220-chess960';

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
const lifeMarks = {
  '生き石': { key:'alive', mark:'○' },
  '死に石': { key:'dead', mark:'×' },
  'どちらでもない石': { key:'uncertain', mark:'―' },
  '判定を中断した石': { key:'interrupted', mark:'？' },
};

function text(node, value) { node.textContent = value; }

export function goPracticeOutcome(state) {
  if (!state.result) return undefined;
  const difference = state.goScore?.difference;
  if (Number.isFinite(difference)) {
    const color = difference === 0 ? 'neutral' : difference > 0 ? 'B' : 'W';
    const result = difference === 0 ? '引き分け' : `${color === 'B' ? '黒' : '白'}${Math.abs(difference)}目勝ち`;
    return { text: `中国ルールで${result}なのかなあ？\n死活判定できる人に聞いてください。`, color };
  }
  return { text: state.result, color: state.result.startsWith('黒') ? 'B' : state.result.startsWith('白') ? 'W' : 'neutral', hidePass: true };
}

export function countGoPrisoners(frames) {
  const prisoners = { black: 0, white: 0 };
  for (let step = 1; step < frames.length; step++) {
    const previous = frames[step - 1].board;
    const current = frames[step].board;
    for (let point = 0; point < previous.length; point++) {
      if (previous[point] === 'W' && !current[point]) prisoners.black++;
      if (previous[point] === 'B' && !current[point]) prisoners.white++;
    }
  }
  return prisoners;
}

export async function mountPracticeMatch(root, { game, studioBase, portraitBase, lobbyUrl, workerUrl = new URL('./worker.js?v=20261220-chess960', import.meta.url), gameOptions }) {
  const options = { ...readMatchOptions(new URL(location.href), game), game };
  const returnUrl = practiceUrl(new URL(lobbyUrl, location.href), options);
  const lobbyBreadcrumbs = document.querySelectorAll('[data-site-navigation] a[aria-label="対局ロビー"]');
  for (const link of lobbyBreadcrumbs) link.href = returnUrl.href;
  const lobbyLinkMarkup = lobbyBreadcrumbs.length ? '' : '<a data-lobby>ロビーへ</a>';
  if (!options.versionSupported) {
    root.innerHTML = `<p class="practice-status">この対局URLの設定形式は未対応です。ロビーで条件を選び直してください。</p>${lobbyLinkMarkup}`;
    const link = root.querySelector('[data-lobby]');
    if (link) link.href = returnUrl.href;
    return;
  }
  replacePracticeUrl(options, { includeGame: false });
  const playerSide = options.humanFirst ? games[game].first : games[game].second;
  const opponent = characters[options.opponent];
  root.innerHTML = `<div class="practice-match-layout">
    <section class="practice-board-panel" aria-label="対局盤">
      <div class="practice-board" data-board></div>
      ${game === 'go' ? `<div class="practice-prisoners" aria-live="polite">
        <span class="practice-komi"><strong>コミ</strong><span data-komi>―</span>目</span>
        <strong>アゲハマ</strong>
        <span>黒 <span class="practice-prisoner-stone stone-W" aria-hidden="true"></span> <span data-black-prisoners>0</span>石</span>
        <span>白 <span class="practice-prisoner-stone stone-B" aria-hidden="true"></span> <span data-white-prisoners>0</span>石</span>
      </div>` : ''}
      <div class="practice-promotion" data-choices hidden></div>
      ${game === 'renju' ? '<div class="practice-renju-opening-controls" data-opening-actions hidden></div>' : ''}
      <div class="practice-controls"><button type="button" data-pass ${game === 'go' ? 'disabled' : 'hidden'}>パス</button><button type="button" data-resign disabled>投了</button><button type="button" data-restart>もう一局</button></div>
      ${game === 'go' ? `<div class="practice-life-controls">
        <button type="button" data-adjudicate disabled>きふわらべによる死活判定</button>
        <p>きふわらべが死活判定するので、間違っていることもあります。</p>
        <p class="practice-life-status" data-life-status role="status" hidden></p>
      </div>` : ''}
    </section>
    <section class="practice-match-sidebar" aria-label="対局の情報">
      <div class="practice-player"><img alt="" width="120" height="168" data-portrait><div><span>対局相手</span><h2 data-opponent></h2><p data-ability></p><small data-engine></small></div></div>
      <div class="practice-player practice-human"><div><span>あなた</span><h2 data-side></h2></div></div>
      <p class="practice-status" role="status" aria-live="polite" data-status>思考エンジンを準備しています…</p>
      <p class="practice-error" role="alert" data-error hidden></p>
      ${game === 'renju' ? '<p class="practice-opening-pattern" data-pattern hidden></p>' : ''}
      <p class="practice-rules" data-rules></p>
      <div class="practice-actions"><button type="button" data-download disabled>棋譜を保存</button>${lobbyLinkMarkup}</div>
    </section>
  </div>`;
  const get = name => root.querySelector(`[data-${name}]`);
  const { mountCommentaryBoard, ensureCommentaryBoardStyles } = await import(new URL('shared/commentary-board.js', studioBase).href);
  const createGoResultNotice = game === 'go' ? (await import(new URL('shared/pass-notice.js', studioBase).href)).createResultNotice : undefined;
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
  const lobbyLink = get('lobby');
  if (lobbyLink) lobbyLink.href = returnUrl.href;
  const rules = {
    go: `${options.size}路・中国式面積計算。二連続パスで終局。死石は盤上で取り切るルールです。`,
    shogi: '平手。駒を選んでから行き先を選びます。持ち駒も打てます。',
    renju: `15路・${openingRules[options.opening]}。黒は禁手あり、白は五連以上で勝ち。`,
    chess: options.variant === 'chess960'
      ? `チェス960・配置番号 ${options.position}。キャスリングはキングを選び、続いて対象のルークを選びます。３回同一局面や50手ルールは自動で引き分けにします。`
      : '通常のチェス。３回同一局面や50手ルールは自動で引き分けにします。',
  };
  text(get('rules'), rules[game]);
  const pieces = game === 'chess' || game === 'shogi';
  const icons = game === 'shogi' && config.pieceStyle.initialIcons(new URL(location.href));
  let client, state, record, board, selected, drop, showGoResult, busy = true, generation = 0;
  let lifeAnalysis = null;
  const fileSuffix = { go:'sgf', renju:'sgf', shogi:'csa', chess:'pgn' };

  function legal() { return state?.humanTurn && !busy && !state.result ? state.legal : []; }
  function clearSelection() { selected = undefined; drop = undefined; get('choices').hidden = true; }
  function refreshSelection() {
    const moves = legal();
    const opening = state?.renjuOpening;
    const destinations = new Set(moves.filter(move => pieces ? (drop ? move.drop === drop : selected !== undefined && move.from === selected) : false).map(move => move.to));
    for (const [index, cell] of board.cells.entries()) {
      cell.classList.toggle('practice-legal-target', destinations.has(index));
      cell.classList.toggle('practice-selected-source', index === selected);
    }
    board.selectPoint(selected);
    if (game === 'renju') refreshRenjuOpening(opening, moves);
    const drops = [...new Set(moves.map(move => move.drop).filter(Boolean))];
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
          slot.setAttribute('aria-pressed', String(drop === code));
          slot.onclick = () => chooseDrop(code);
          slot.onkeydown = event => { if(event.key==='Enter'||event.key===' '){event.preventDefault();chooseDrop(code);} };
        } else {
          slot.removeAttribute('tabindex'); slot.removeAttribute('role'); slot.removeAttribute('aria-label'); slot.removeAttribute('aria-pressed'); slot.onclick = null; slot.onkeydown = null;
        }
      }
    }
    const passAvailable = moves.some(move => move.id === 'pass');
    get('pass').hidden = game !== 'go' && !passAvailable;
    get('pass').disabled = !passAvailable;
    get('resign').disabled = !moves.length || !!state?.result;
    if (game === 'go') get('adjudicate').disabled = busy || !state;
  }
  function refreshRenjuOpening(opening, moves) {
    const active = opening && opening.phase !== 'normal' && !state.result;
    const targets = new Set(active ? moves.filter(move => move.to !== null).map(move => move.to) : []);
    const candidates = new Map((opening?.candidates ?? []).map((point, index) => [point, index+1]));
    for (const [index, cell] of board.cells.entries()) {
      cell.classList.toggle('practice-opening-target', targets.has(index));
      cell.querySelector('.practice-fifth-candidate')?.remove();
      if (candidates.has(index)) {
        const mark = Object.assign(document.createElement('span'), {className:'practice-fifth-candidate', textContent:String(candidates.get(index))});
        mark.setAttribute('aria-hidden','true');
        cell.append(mark);
      }
    }
    const actions = get('opening-actions');
    const labels = { keep:'そのまま続ける', swap:'黒白を交替する', offer10:'5手目の候補を10か所提示する' };
    actions.replaceChildren(...moves.filter(move => Object.hasOwn(labels, move.id)).map(move => {
      const button = Object.assign(document.createElement('button'), {type:'button', textContent:labels[move.id]});
      button.addEventListener('click', () => void apply(move));
      return button;
    }));
    actions.hidden = !actions.childElementCount;
    text(get('side'), opening?.humanBlack ? '黒' : '白');
    const pattern = get('pattern');
    const label = patternLabel(opening?.pattern);
    pattern.hidden = !label;
    text(pattern, label ? `珠型　${label}` : '');
  }
  function renjuOpeningStatus() {
    const opening = state.renjuOpening;
    if (!opening || opening.phase === 'normal' || state.result) return null;
    if (!state.humanTurn) return `${opponent.name}が開局の手順を選んでいます…`;
    const color = state.turnName;
    if (opening.phase === 'swap') return opening.moveNumber === 5 ? '4手目が打たれました。黒白交替の選択、または黒5の候補を10か所提示できます。' : `${opening.moveNumber-1}手目が打たれました。黒白を交替するか選んでください。`;
    if (opening.phase === 'offer') return `黒5の候補を選んでください（${opening.candidates.length} / 10）。`;
    if (opening.phase === 'choose') return '黒5として残す候補を1か所選んでください。';
    if (opening.phase === 'sixth') return '白6を盤上の空いている交点に打ってください。';
    const width = 2 * opening.moveNumber - 1;
    return opening.moveNumber === 1 ? '黒1を天元に打ってください。' : `${color}${opening.moveNumber}を中央${width}×${width}の範囲に打ってください。`;
  }
  function clearLifeAnalysis() {
    if (game !== 'go') return;
    lifeAnalysis = null;
    const button = get('adjudicate');
    text(button, 'きふわらべによる死活判定');
    button.setAttribute('aria-pressed', 'false');
    get('life-status').hidden = true;
    for (const cell of board?.cells ?? []) {
      delete cell.dataset.practiceLife;
      cell.querySelector('.practice-life-mark')?.remove();
      const target = cell.querySelector('.commentary-board-target[data-life-label]');
      if (target) {
        target.setAttribute('aria-label', target.dataset.lifeLabel);
        delete target.dataset.lifeLabel;
      }
    }
  }
  function showLifeAnalysis(report) {
    lifeAnalysis = report;
    const counts = Object.fromEntries(Object.keys(lifeMarks).map(status => [status, 0]));
    for (const group of report.groups) {
      const style = lifeMarks[group.status];
      if (!style) continue;
      counts[group.status] += group.stones.length;
      for (const index of group.stones) {
        const cell = board.cells[index];
        if (!cell?.querySelector('.commentary-stone')) continue;
        cell.dataset.practiceLife = style.key;
        const mark = Object.assign(document.createElement('span'), { className:'practice-life-mark', textContent:style.mark });
        mark.setAttribute('aria-hidden', 'true');
        cell.append(mark);
        const target = cell.querySelector('.commentary-board-target');
        target.dataset.lifeLabel = target.getAttribute('aria-label');
        target.setAttribute('aria-label', `${target.dataset.lifeLabel} ${group.status}`);
      }
    }
    const summary = get('life-status');
    text(summary, Object.entries(counts).map(([status, count]) => `${lifeMarks[status].mark} ${status} ${count}石`).join(' ／ ') + (report.budgetExhausted ? '（時間・探索上限あり）' : ''));
    summary.hidden = false;
    text(get('adjudicate'), '死活判定を消す');
    get('adjudicate').setAttribute('aria-pressed', 'true');
  }
  function chooseDrop(code) {
    selected = undefined;
    drop = code;
    get('choices').hidden = true;
    text(get('status'), `${shogiDrops[code]}を打つマスを選んでください。`);
    refreshSelection();
  }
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
      if (createGoResultNotice) showGoResult = createGoResultNotice(board.grid);
    } else {
      record.frames.splice(0, record.frames.length, ...decoded.frames);
      record.outcome = decoded.outcome;
    }
    board.show(record.frames.length - 1, undefined, { animate });
    const outcome = game === 'go' ? goPracticeOutcome(next) : undefined;
    if (game === 'go') {
      const komi = next.goScore?.komi;
      if (Number.isFinite(komi)) text(get('komi'), komi);
      if (outcome?.hidePass) {
        const passNotice = board.grid.querySelector('.commentary-pass-notice');
        if (passNotice) passNotice.hidden = true;
      }
      showGoResult(outcome);
      const prisoners = countGoPrisoners(record.frames);
      for (const side of ['black', 'white']) {
        const counter = get(`${side}-prisoners`);
        if (counter.textContent !== String(prisoners[side])) text(counter, prisoners[side]);
      }
    }
    clearSelection();
    refreshSelection();
    get('download').disabled = false;
    text(get('status'), outcome?.text ?? state.result ?? renjuOpeningStatus() ?? (state.humanTurn ? `${state.turnName}番です。あなたの着手をどうぞ。` : `${opponent.name}が考えています…`));
  }
  function report(error) {
    get('error').hidden = false;
    text(get('error'), error.message || String(error));
    text(get('status'), '対局を続けられません。もう一局から再開できます。');
    busy = true;
    if (board) refreshSelection();
  }
  async function thinkIfNeeded(token) {
    while (!state.result && !state.humanTurn) {
      busy = true;
      refreshSelection();
      // One turn can contain a colour decision, candidate proposals and a placement.
      await new Promise(resolve => setTimeout(resolve, state.renjuOpening?.phase === 'offer' ? 90 : 320));
      if (token !== generation) return;
      const next = await client.call('think');
      if (token !== generation) return;
      busy = false;
      display(next);
    }
    busy = false;
    refreshSelection();
  }
  async function apply(move) {
    if (!legal().some(candidate => candidate.id === move.id)) return;
    const token = generation;
    busy = true;
    clearLifeAnalysis();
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
    clearLifeAnalysis();
    if (game === 'go') get('adjudicate').disabled = true;
    state = record = board = showGoResult = undefined;
    get('board').replaceChildren();
    if (game === 'go') {
      text(get('komi'), '―');
      text(get('black-prisoners'), 0);
      text(get('white-prisoners'), 0);
    }
    get('error').hidden = true;
    get('download').disabled = get('resign').disabled = true;
    get('pass').hidden = game !== 'go';
    get('pass').disabled = true;
    get('choices').hidden = true;
    if (game === 'renju') { get('opening-actions').hidden = true; get('pattern').hidden = true; }
    text(get('status'), '思考エンジンを準備しています…');
    busy = true;
    try {
      client = new EngineClient(workerUrl);
      const next = await client.call('start', game, options.opponent, options.humanFirst, options.size, options.opening, options.pattern, options.variant, options.position);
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
    try {
      const next = await client.call('resign');
      if (token === generation) { busy = false; display(next, false); }
    }
    catch(error) { if (token === generation) report(error); }
  });
  if (game === 'go') get('adjudicate').addEventListener('click', async () => {
    if (busy || !state) return;
    if (lifeAnalysis) { clearLifeAnalysis(); return; }
    const token = generation;
    busy = true;
    refreshSelection();
    const summary = get('life-status');
    text(summary, 'きふわらべが死活を判定しています…');
    summary.hidden = false;
    try {
      const report = await client.call('adjudicate');
      if (token === generation) showLifeAnalysis(report);
    } catch (error) {
      if (token === generation) text(summary, `死活判定に失敗しました。${error.message || error}`);
    } finally {
      if (token === generation) { busy = false; refreshSelection(); }
    }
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
