import { maxMoves, recordedSeconds } from '../shared/record-limits.js';
const csaPieces = {
  FU: '歩', KY: '香', KE: '桂', GI: '銀', KI: '金', KA: '角', HI: '飛', OU: '玉',
  TO: 'と', NY: '杏', NK: '圭', NG: '全', UM: '馬', RY: '竜',
};
const promotions = { FU: 'TO', KY: 'NY', KE: 'NK', GI: 'NG', KA: 'UM', HI: 'RY' };
const basePieces = Object.fromEntries(Object.entries(promotions).map(([base, promoted]) => [promoted, base]));
const handOrder = ['HI', 'KA', 'KI', 'GI', 'KE', 'KY', 'FU'];
const stock = { FU: 18, KY: 4, KE: 4, GI: 4, KI: 4, KA: 2, HI: 2 };
const opponent = side => side === '+' ? '-' : '+';
const csaIndex = square => (Number(square[1]) - 1) * 9 + 9 - Number(square[0]);
const shogiFiles = [...'987654321'];
const shogiRanks = [...'一二三四五六七八九'];

export const shogiBoardRecord = { game: 'shogi', size: 9, files: shogiFiles, ranks: shogiRanks, pieces: csaPieces, handOrder };

function gameOutcome(end, turn) {
  const win = side => ({ text: side === '+' ? '先手勝ち' : '後手勝ち', englishText: side === '+' ? 'Black Win' : 'White Win', color: side === '+' ? 'B' : 'W' });
  const foul = side => ({ text: side === '+' ? '先手反則負け' : '後手反則負け', englishText: side === '+' ? 'Black Foul Loss' : 'White Foul Loss', color: side === '+' ? 'W' : 'B' });
  switch (end) {
    case '%TORYO': case '%TIME_UP': case '%TSUMI': return win(opponent(turn));
    case '%KACHI': return win(turn);
    case '%ILLEGAL_MOVE': return foul(turn);
    case '%+ILLEGAL_ACTION': return foul('+');
    case '%-ILLEGAL_ACTION': return foul('-');
    case '%SENNICHITE': return { text: '千日手', englishText: 'Repetition Draw', color: 'neutral' };
    case '%JISHOGI': case '%HIKIWAKE': return { text: '引き分け', englishText: 'Draw', color: 'neutral' };
    case '%CHUDAN': return { text: '対局中断', englishText: 'Game Suspended', color: 'neutral' };
    case '%ERROR': return { text: '対局不成立', englishText: 'No Contest', color: 'neutral' };
    default: return undefined;
  }
}

function standardShogi() {
  return [
    '-KY -KE -GI -KI -OU -KI -GI -KE -KY',
    '. -HI . . . . . -KA .',
    '-FU -FU -FU -FU -FU -FU -FU -FU -FU',
    '. . . . . . . . .', '. . . . . . . . .', '. . . . . . . . .',
    '+FU +FU +FU +FU +FU +FU +FU +FU +FU',
    '. +KA . . . . . +HI .',
    '+KY +KE +GI +KI +OU +KI +GI +KE +KY',
  ].join(' ').split(' ').map(piece => piece === '.' ? '' : piece);
}

export function parseCsa(source) {
  let board = Array(81).fill('');
  const hands = { '+': {}, '-': {} };
  const names = { '+': '', '-': '' };
  const frames = [];
  const rows = new Set();
  let turn;
  let started = false;
  let setup = false;
  let allInHand;
  let end = '';
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/).flatMap(line => /^[N$']/.test(line.trimStart()) ? [line] : line.split(','));
  const snapshot = (point, label, from = null) => ({ board: [...board], hands: { '+': { ...hands['+'] }, '-': { ...hands['-'] } }, point, from, label });
  const addHand = (side, code, count) => {
    if (!handOrder.includes(code)) throw Error('持ち駒の駒種が無効です。');
    hands[side][code] = (hands[side][code] || 0) + count;
  };
  const start = () => {
    if (started) return;
    if (!setup || !turn) throw Error('CSAの初期配置と手番（＋または－）を指定してください。');
    if (rows.size && rows.size !== 9) throw Error('CSAの盤面はP1からP9まで指定してください。');
    if (allInHand) for (const code of handOrder) {
      const occupied = board.filter(piece => (basePieces[piece.slice(1)] || piece.slice(1)) === code).length;
      const count = stock[code] - occupied - (hands['+'][code] || 0) - (hands['-'][code] || 0);
      if (count < 0) throw Error('初期配置の駒数が多すぎます。');
      addHand(allInHand, code, count);
    }
    frames.push(snapshot(null, '開始局面'));
    started = true;
  };

  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line || /^[V'$]/.test(line)) continue;
    if (/^T\d+$/.test(line)) {
      const frame = frames.at(-1);
      if (!end && frames.length > 1 && frame.elapsedSeconds === undefined) {
        frame.elapsedSeconds = recordedSeconds(line.slice(1));
      }
      continue;
    }
    try {
      if (line === '/') throw Error('一度に読み込める棋譜は１局です。');
      if (line.startsWith('%')) {
        start();
        if (!end) end = line;
        continue;
      }
      if (line.startsWith('N+') || line.startsWith('N-')) {
        names[line[1]] = line.slice(2);
        continue;
      }
      if (line === '+' || line === '-') {
        if (started || turn) throw Error('手番の指定が重複しています。');
        turn = line;
        continue;
      }
      if (line.startsWith('P')) {
        if (started || turn) throw Error('手番の前に初期配置を指定してください。');
        if (line.startsWith('PI')) {
          if (setup) throw Error('平手の初期配置が重複しています。');
          board = standardShogi();
          for (const item of line.slice(2).match(/.{1,4}/g) || []) {
            if (!/^[1-9]{2}[A-Z]{2}$/.test(item)) throw Error('駒落ちの指定が無効です。');
            const index = csaIndex(item.slice(0, 2));
            if (board[index].slice(1) !== item.slice(2)) throw Error('取り除く駒が初期配置と一致しません。');
            board[index] = '';
          }
        } else if (/^P[1-9]/.test(line)) {
          const rank = Number(line[1]) - 1;
          const pieces = raw.trimStart().slice(2).padEnd(27).match(/.{3}/g);
          if (rows.has(rank) || pieces?.length !== 9) throw Error('盤面の段の指定が無効です。');
          rows.add(rank);
          pieces.forEach((piece, column) => {
            if (/^\s*\*?\s*$/.test(piece)) return;
            if (!/^[+-]/.test(piece) || !csaPieces[piece.slice(1)]) throw Error('盤面の駒種が無効です。');
            board[rank * 9 + column] = piece;
          });
        } else if (/^P[+-]/.test(line)) {
          for (const item of line.slice(2).match(/.{1,4}/g) || []) {
            const square = item.slice(0, 2);
            const code = item.slice(2);
            const side = line[1];
            if (square === '00' && code === 'AL' && !allInHand) allInHand = side;
            else if (!csaPieces[code]) throw Error('初期配置の駒種が無効です。');
            else if (square === '00') addHand(side, code, 1);
            else if (/^[1-9]{2}$/.test(square) && !board[csaIndex(square)]) board[csaIndex(square)] = side + code;
            else throw Error('初期配置のマスが無効か重複しています。');
          }
        } else throw Error('初期配置の形式が無効です。');
        setup = true;
        continue;
      }
      const move = /^([+-])(00|[1-9]{2})([1-9]{2})([A-Z]{2})$/.exec(line);
      if (!move || !csaPieces[move[4]] || end) throw Error('CSAの着手として読めません。');
      start();
      const [, side, from, to, code] = move;
      if (side !== turn) throw Error('着手の先後が手番と一致しません。');
      const point = csaIndex(to);
      const target = board[point];
      if (target.startsWith(side)) throw Error('移動先に自分の駒があります。');
      if (from === '00') {
        if (target || !(hands[side][code] > 0)) throw Error('持ち駒を打てません。');
        addHand(side, code, -1);
      } else {
        const fromIndex = csaIndex(from);
        const piece = board[fromIndex];
        if (!piece.startsWith(side) || ![piece.slice(1), promotions[piece.slice(1)]].includes(code)) {
          throw Error('移動元の駒が棋譜と一致しません。');
        }
        if (target) addHand(side, basePieces[target.slice(1)] || target.slice(1), 1);
        board[fromIndex] = '';
      }
      board[point] = side + code;
      frames.push(snapshot(point, `${frames.length}手目 ${side === '+' ? '▲' : '△'}${to[0]}${shogiRanks[Number(to[1]) - 1]}${csaPieces[code]}`, from === '00' ? null : csaIndex(from)));
      if (frames.length > maxMoves + 1) throw Error(`着手は${maxMoves}手まで読み込めます。`);
      turn = opponent(side);
    } catch (error) {
      throw Error(`CSAの項目 ${i + 1} — ${error.message}`);
    }
  }
  start();
  return { ...shogiBoardRecord, frames, names, end, outcome: gameOutcome(end, turn) };
}
