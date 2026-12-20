import { Chess, parsePgnSyntax } from './vendor/chess-1.4.0.js';

const files = 'abcdefgh';
const square = index => files[index % 8] + (8 - Math.floor(index / 8));
const indexOf = name => (8-Number(name[1]))*8 + files.indexOf(name[0]);
const isWhite = piece => piece === piece.toUpperCase();
const boardFromFen = fen => [...fen.split(' ')[0].replaceAll('/','')]
  .flatMap(piece => /[1-8]/.test(piece) ? Array(Number(piece)).fill('') : [piece]);

export function chess960BackRank(number) {
  if (!Number.isInteger(number) || number < 0 || number > 959) throw Error('配置番号は0～959です。');
  const rank = Array(8).fill('');
  rank[(number % 4)*2+1] = 'B'; number = Math.floor(number/4);
  rank[(number % 4)*2] = 'B'; number = Math.floor(number/4);
  const empty = () => rank.flatMap((piece,index) => piece ? [] : [index]);
  rank[empty()[number%6]] = 'Q'; number = Math.floor(number/6);
  const spaces = empty();
  const pairs = [];
  for(let a=0;a<5;a++) for(let b=a+1;b<5;b++) pairs.push([a,b]);
  for(const i of pairs[number]) rank[spaces[i]] = 'N';
  const [left,king,right] = empty();
  rank[left] = rank[right] = 'R'; rank[king] = 'K';
  return rank.join('');
}

function encodeBoard(board) {
  return Array.from({length:8},(_,r) => board.slice(r*8,r*8+8).map(piece=>piece||'.').join('')
    .replace(/\.+/g,empty=>String(empty.length))).join('/');
}

function normalizeRights(board, rights) {
  if (!rights || rights === '-') return '';
  const used = new Set();
  let result = '';
  for(const right of rights) {
    const white = isWhite(right), base = white?56:0;
    const king = board.indexOf(white?'K':'k');
    if (king < base || king >= base+8) throw Error('キャスリングのキングが初期段にありません。');
    const tag = right.toUpperCase();
    let rook;
    if (tag === 'K' || tag === 'Q') {
      const rooks = Array.from({length:8},(_,i)=>base+i)
        .filter(i=>board[i]===(white?'R':'r') && (tag==='K'?i>king:i<king));
      rook = tag==='K'?rooks.at(-1):rooks[0];
    } else if (/^[A-H]$/.test(tag)) rook = base+tag.charCodeAt(0)-65;
    const side = String(white)+(rook>king?'K':'Q');
    if (rook === undefined || board[rook]!==(white?'R':'r') || used.has(side)) throw Error('キャスリングの権利が不正です。');
    used.add(side);
    result += white?files[rook%8].toUpperCase():files[rook%8];
  }
  return result;
}

const rookSquare = right => (isWhite(right)?56:0)+files.indexOf(right.toLowerCase());
function setFenRights(fen, rights) {
  const fields = fen.split(' ');
  fields[2] = rights || '-';
  return fields.join(' ');
}
function path(from,to) {
  return Array.from({length:Math.abs(to-from)+1},(_,i)=>Math.min(from,to)+i);
}

export function isChess960Pgn(source) {
  return /^\s*\[\s*Variant\s+"(?:Chess\s?960|Fischerandom|Fischer\s?Random(?:\s?Chess)?)"\s*\]/im.test(source);
}

export function parseChess960Pgn(source) {
  const parsed = parsePgnSyntax(source);
  const headers = parsed.headers;
  const initialTag = Object.entries(headers).find(([key])=>key.toLowerCase()==='fen')?.[1];
  if (!initialTag) throw Error('Chess960には初期局面のFENタグが必要です。');
  const initial = initialTag.trim().split(/\s+/).join(' ');
  let chess = new Chess(setFenRights(initial,''));
  let rights = normalizeRights(boardFromFen(initial),initial.split(' ')[2]);
  const initialFen = setFenRights(chess.fen(),rights);
  const moves = [];
  let node = parsed.root;
  while(node) {
    if (node.move) {
      if (moves.length>=2000) throw Error('着手は2000手まで読み込めます。');
      const before = setFenRights(chess.fen(),rights);
      const color = chess.turn();
      const white = color==='w', other = white?'b':'w';
      const base = white?56:0;
      const board = boardFromFen(before);
      const token = node.move.replaceAll('0','O');
      if (/^O-O(?:-O)?[+#]?$/.test(token)) {
        const king = board.indexOf(white?'K':'k');
        const kingSide = !token.startsWith('O-O-O');
        const right = [...rights].find(r=>isWhite(r)===white && (rookSquare(r)>king)===kingSide);
        if (!right || king<base || king>=base+8) throw Error('キャスリングの権利がありません。');
        const rook = rookSquare(right), kingTo = base+(kingSide?6:2), rookTo = base+(kingSide?5:3);
        if (board[rook] !== (white?'R':'r')) throw Error('キャスリングのルークがありません。');
        if ([...path(king,kingTo),...path(rook,rookTo)].some(i=>i!==king&&i!==rook&&board[i]))
          throw Error('キャスリングの経路が空いていません。');
        const transit = new Chess(chess.fen());
        transit.remove(square(king));
        if (chess.isAttacked(square(king),other)
          || path(king,kingTo).filter(i=>i!==kingTo).some(i=>transit.isAttacked(square(i),other)))
          throw Error('キャスリングでキングが利きに入ります。');
        board[king] = board[rook] = '';
        board[kingTo] = white?'K':'k'; board[rookTo] = white?'R':'r';
        const fields = before.split(' ');
        const fullMove = Number(fields[5])+(white?0:1);
        const fen = `${encodeBoard(board)} ${other} - - ${Number(fields[4])+1} ${fullMove}`;
        chess = new Chess(fen);
        if (chess.isAttacked(square(kingTo),other)) throw Error('キャスリングの移動先が攻撃されています。');
        rights = [...rights].filter(r=>isWhite(r)!==white).join('');
        const san = (kingSide?'O-O':'O-O-O')+(chess.isCheckmate()?'#':chess.isCheck()?'+':'');
        moves.push({before,after:setFenRights(chess.fen(),rights),color,from:square(king),to:square(kingTo),san,
          flags:kingSide?'k':'q',rook:{from:rook,to:rookTo}});
      } else {
        const move = chess.move(node.move);
        const from = indexOf(move.from), to = indexOf(move.to);
        rights = [...rights].filter(r=>!(move.piece==='k'&&isWhite(r)===white) && rookSquare(r)!==from && rookSquare(r)!==to).join('');
        moves.push({...move,before,after:setFenRights(chess.fen(),rights)});
      }
    }
    node = node.variations[0];
  }
  return {headers:{...headers,Result:parsed.result??headers.Result},initial:initialFen,moves};
}
