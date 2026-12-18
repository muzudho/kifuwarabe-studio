import { maxMoves, recordedSeconds } from './record-limits.js';

function sgfMainLine(source) {
  let cursor = 0;
  const nodes = [];
  function space() { while (/\s/.test(source[cursor] ?? '')) cursor++; }
  function take(token) {
    space();
    if (source[cursor] !== token) return false;
    cursor++;
    return true;
  }
  function value() {
    let text = '';
    while (cursor < source.length) {
      const part = source[cursor++];
      if (part === ']') return text;
      if (part === '\\') {
        const next = source[cursor++];
        if (next === '\r' && source[cursor] === '\n') cursor++;
        if (next !== '\r' && next !== '\n' && next !== undefined) text += next;
      } else text += part;
    }
    throw Error('SGFのプロパティを閉じる ] がありません。');
  }
  function tree(keep, depth) {
    if (depth > 100) throw Error('SGFの分岐が深すぎます。');
    if (!take('(') || !take(';')) throw Error('SGFのゲームツリーが見つかりません。');
    do {
      const properties = new Map();
      space();
      while (/[A-Z]/.test(source[cursor] ?? '')) {
        const start = cursor;
        while (/[A-Z]/.test(source[cursor] ?? '')) cursor++;
        const name = source.slice(start, cursor);
        if (!take('[')) throw Error(`SGFの${name}に値がありません。`);
        const values = [value()];
        while (take('[')) values.push(value());
        properties.set(name, [...(properties.get(name) || []), ...values]);
        space();
      }
      if (keep) nodes.push(properties);
    } while (take(';'));
    let first = true;
    space();
    while (source[cursor] === '(') {
      tree(keep && first, depth + 1);
      first = false;
      space();
    }
    if (!take(')')) throw Error('SGFのゲームツリーを閉じる ) がありません。');
  }
  tree(true, 0);
  space();
  if (cursor !== source.length) throw Error('一度に読み込める棋譜は１局です。');
  return nodes;
}

export function parseStoneSgf(source, game) {
  const nodes = sgfMainLine(source.replace(/^\uFEFF/, ''));
  const renju = game === 'renju';
  const studyProperties = ['AB', 'AW', 'AE', 'N', 'LB', 'SQ', 'TB', 'TW'];
  const hasStudyContent = node => studyProperties.some(property => node.has(property));
  const study = nodes.every(node => !node.has('B') && !node.has('W'))
    && nodes.slice(1).some(hasStudyContent);
  const gameId = nodes[0].get('GM')?.[0] || '1';
  if (renju ? gameId !== '4' : gameId !== '1') {
    throw Error(renju ? '連珠のSGF（GM[4]）を貼り付けてください。' : '囲碁のSGFを貼り付けてください。');
  }
  const size = Number(nodes[0].get('SZ')?.[0] || (renju ? 15 : 19));
  if (renju && size !== 15) throw Error('連珠の盤は15路（SZ[15]）です。');
  if (!Number.isInteger(size) || size < 2 || size > 25) throw Error('２〜25路の正方形の盤に対応しています。');
  const files = [...(renju ? 'ABCDEFGHIJKLMNO' : 'ABCDEFGHJKLMNOPQRSTUVWXYZ')].slice(0, size);
  const ranks = Array.from({ length: size }, (_, index) => String(size - index));
  const board = Array(size * size).fill('');
  const frames = study ? [] : [{ board: [...board], point: null, label: '開始局面' }];
  function point(value) {
    if (!/^[a-y]{2}$/.test(value)) throw Error(`SGFの座標「${value}」を読めません。`);
    const x = value.charCodeAt(0) - 97, y = value.charCodeAt(1) - 97;
    if (x >= size || y >= size) throw Error(`SGFの座標「${value}」は盤の外です。`);
    return y * size + x;
  }
  function area(value) {
    const [from, to, extra] = value.split(':');
    const start = point(from);
    if (to === undefined) return [start];
    const end = point(to);
    if (extra !== undefined || start % size > end % size || Math.floor(start / size) > Math.floor(end / size)) {
      throw Error('SGFの配置範囲が無効です。');
    }
    const result = [];
    for (let y = Math.floor(start / size); y <= Math.floor(end / size); y++) {
      for (let x = start % size; x <= end % size; x++) result.push(y * size + x);
    }
    return result;
  }
  function adjacent(index) {
    return [index % size ? index - 1 : -1, index % size < size - 1 ? index + 1 : -1,
      index >= size ? index - size : -1, index < size * (size - 1) ? index + size : -1].filter(p => p >= 0);
  }
  function annotations(node) {
    const marks = new Map();
    function mark(index, values) {
      marks.set(index, { ...marks.get(index), ...values });
    }
    for (const value of node.get('LB') || []) {
      const separator = value.indexOf(':');
      if (separator < 0) throw Error('SGFのLBには座標とラベルを指定してください。');
      mark(point(value.slice(0, separator)), { label: value.slice(separator + 1) });
    }
    for (const value of node.get('SQ') || []) {
      for (const index of area(value)) mark(index, { square: true });
    }
    if (!renju) for (const [property, color] of [['TB', 'B'], ['TW', 'W']]) {
      for (const value of node.get(property) || []) {
        if (!value) continue;
        for (const index of area(value)) mark(index, { territory: color });
      }
    }
    return [...marks].map(([index, values]) => ({ index, ...values }));
  }
  function group(start) {
    const stones = new Set([start]);
    let live = false;
    for (const index of stones) for (const next of adjacent(index)) {
      if (!board[next]) live = true;
      else if (board[next] === board[start]) stones.add(next);
    }
    return { stones, live };
  }
  for (const node of nodes) {
    for (const [property, color] of [['AE', ''], ['AB', 'B'], ['AW', 'W']]) {
      for (const location of node.get(property) || []) for (const index of area(location)) board[index] = color;
    }
    const black = node.get('B'), white = node.get('W');
    const move = black || white;
    if (study) {
      const title = node.get('N')?.[0]?.trim();
      if (!frames.length || hasStudyContent(node)) {
        frames.push({
          board: [...board], point: null, annotations: annotations(node),
          label: `ステップ${frames.length + 1}${title ? '　' + title : ''}`,
        });
        if (frames.length > maxMoves + 1) throw Error(`研究ステップは${maxMoves + 1}件まで読み込めます。`);
      }
      continue;
    }
    if (!move) {
      frames.at(-1).board = [...board];
      continue;
    }
    if ((black && white) || move.length !== 1) throw Error('SGFの１ノードにつき１手を指定してください。');
    const color = black ? 'B' : 'W';
    const label = `${frames.length}手目 ${black ? '黒' : '白'}`;
    const target = move[0] === '' || (!renju && move[0] === 'tt' && size <= 19) ? null : point(move[0]);
    if (target !== null) {
      if (board[target]) throw Error(`${label}の着手先に石があります。`);
      board[target] = color;
      if (!renju) {
        for (const next of adjacent(target)) if (board[next] && board[next] !== color) {
          const enemy = group(next);
          if (!enemy.live) for (const stone of enemy.stones) board[stone] = '';
        }
        const own = group(target);
        if (!own.live) for (const stone of own.stones) board[stone] = '';
      }
    }
    const frame = { board: [...board], point: target, label: target === null ? label + ' パス' : `${label} ${files[target % size]}${ranks[Math.floor(target / size)]}` };
    if (target === null) frame.pass = color;
    const remaining = recordedSeconds(node.get(black ? 'BL' : 'WL')?.[0]);
    if (remaining !== undefined) {
      frame.remainingSeconds = remaining;
      frame.inOvertime = node.has(black ? 'OB' : 'OW');
    }
    frames.push(frame);
    if (frames.length > maxMoves + 1) throw Error(`着手は${maxMoves}手まで読み込めます。`);
  }
  return { game, size, files, ranks, frames, ...(study ? { study: true } : {}),
    names: { B: nodes[0].get('PB')?.[0], W: nodes[0].get('PW')?.[0] } };
}
