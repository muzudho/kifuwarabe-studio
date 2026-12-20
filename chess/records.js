import { Chess } from './vendor/chess-1.4.0.js';
import { isChess960Pgn, parseChess960Pgn } from './chess960.js';

const files = [...'abcdefgh'];
const ranks = [...'87654321'];
const pieces = { k: 'キング', q: 'クイーン', r: 'ルーク', b: 'ビショップ', n: 'ナイト', p: 'ポーン' };
const point = square => ranks.indexOf(square[1]) * files.length + files.indexOf(square[0]);

function gameOutcome(headers) {
  switch (headers.Result) {
    case '1-0': return { text: 'White Win', color: 'W' };
    case '0-1': return { text: 'Black Win', color: 'B' };
    case '1/2-1/2': return { text: 'Draw', color: 'neutral' };
    default: return headers.Termination?.toLowerCase() === 'abandoned'
      ? { text: '対局不成立', color: 'neutral' } : undefined;
  }
}

function frame(fen, label, move) {
  const board = [...fen.split(' ')[0].replaceAll('/', '')]
    .flatMap(token => /^[1-8]$/.test(token) ? Array(Number(token)).fill('') : [token]);
  const kingSide = move?.flags.includes('k');
  const queenSide = move?.flags.includes('q');
  const rook = move?.rook ?? (kingSide || queenSide
    ? { from: point((kingSide ? 'h' : 'a') + move.from[1]), to: point((kingSide ? 'f' : 'd') + move.from[1]) }
    : undefined);
  // If the king remains on its square, guide and animate the moving rook.
  if (rook && move.from === move.to) return { board, fen, label, point:rook.to, from:rook.from };
  return { board, fen, label, point: move ? point(move.to) : null, from: move ? point(move.from) : null, rook };
}

export function parseChessPgn(source) {
  const text = source.replace(/^\uFEFF/, '').trim();
  let moves, headers, initial;
  try {
    if (isChess960Pgn(text)) ({moves,headers,initial} = parseChess960Pgn(text));
    else {
      const chess = new Chess();
      chess.loadPgn(text);
      moves = chess.history({ verbose: true });
      headers = chess.getHeaders();
      initial = moves[0]?.before ?? chess.fen();
    }
  } catch (error) {
    throw Error(`PGNを読み込めませんでした。 ${error.message}`);
  }
  if (moves.length > 2000) throw Error('着手は2000手まで読み込めます。');
  const frames = [frame(initial, '開始局面')];
  for (const [index, move] of moves.entries()) {
    const number = move.before.split(' ').at(-1);
    const notation = move.color === 'w' ? `${number}.${move.san}` : `${number}...${move.san}`;
    frames.push(frame(move.after, `${index + 1}手目 ${move.color === 'w' ? '白' : '黒'} ${notation}`, move));
  }
  return { game: 'chess', size: 8, files, ranks, pieces, frames, names: { w: headers.White, b: headers.Black }, outcome: gameOutcome(headers) };
}
