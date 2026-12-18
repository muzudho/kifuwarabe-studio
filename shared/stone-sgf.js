import { maxMoves, recordedSeconds } from './record-limits.js';

const markerProperty = 'KFWBG';
const markerColors = ['pink', 'yellow', 'lime', 'cyan'];
const studyProperties = ['AB', 'AW', 'AE', 'N', 'LB', 'SQ', 'MA', 'DD', 'TB', 'TW', markerProperty];

function renjuOutcome(result) {
  const value = result?.trim().toUpperCase();
  if (value?.startsWith('B+')) return { text: '黒勝ち', color: 'B' };
  if (value?.startsWith('W+')) return { text: '白勝ち', color: 'W' };
  if (value === '0' || value === 'DRAW') return { text: '引き分け', color: 'neutral' };
  if (value === 'VOID') return { text: '対局不成立', color: 'neutral' };
  return undefined;
}

function renjuWinningLine(frame, size, winner) {
  const { board } = frame;
  const at = (x, y) => x >= 0 && x < size && y >= 0 && y < size ? board[y * size + x] : undefined;
  const winning = new Set();
  for (const [index, stone] of board.entries()) {
    if (stone !== winner) continue;
    const x = index % size, y = Math.floor(index / size);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      // Only begin at the first stone of a maximal contiguous line.
      if (at(x - dx, y - dy) === winner) continue;
      const line = [];
      let column = x, row = y;
      while (at(column, row) === winner) {
        line.push(row * size + column);
        column += dx;
        row += dy;
      }
      if (line.length === 5 || (winner === 'W' && line.length > 5)) line.forEach(point => winning.add(point));
    }
  }
  return [...winning];
}

function sgfMainLine(source, includeVariations = false) {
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
      const spans = new Map();
      space();
      while (/[A-Z]/.test(source[cursor] ?? '')) {
        const start = cursor;
        while (/[A-Z]/.test(source[cursor] ?? '')) cursor++;
        const name = source.slice(start, cursor);
        if (!take('[')) throw Error(`SGFの${name}に値がありません。`);
        const values = [value()];
        while (take('[')) values.push(value());
        properties.set(name, [...(properties.get(name) || []), ...values]);
        spans.set(name, [...(spans.get(name) || []), { start, end: cursor }]);
        space();
      }
      if (keep || includeVariations) nodes.push({ properties, spans, end: cursor });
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

function coordinateCodec(size) {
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
  const encode = index => String.fromCharCode(97 + index % size, 97 + Math.floor(index / size));
  return { point, area, encode };
}

export function parseStoneSgf(source, game) {
  const nodes = sgfMainLine(source.replace(/^\uFEFF/, '')).map(node => node.properties);
  const renju = game === 'renju';
  const hasStudyContent = node => studyProperties.some(property => node.has(property));
  const setupOnly = nodes.every(node => !node.has('B') && !node.has('W'));
  const study = setupOnly && nodes.slice(1).some(hasStudyContent);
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
  const { point, area } = coordinateCodec(size);
  let dimmed;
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
    for (const value of node.get('MA') || []) {
      for (const index of area(value)) mark(index, { cross: true });
    }
    for (const value of node.get(markerProperty) || []) {
      const [coordinate, color] = value.split(':');
      if (markerColors.includes(color)) mark(point(coordinate), { backgroundMarker: color });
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
  for (const [sgfNode, node] of nodes.entries()) {
    if (node.has('DD')) dimmed = [...new Set(node.get('DD').filter(Boolean).flatMap(area))];
    for (const [property, color] of [['AE', ''], ['AB', 'B'], ['AW', 'W']]) {
      for (const location of node.get(property) || []) for (const index of area(location)) board[index] = color;
    }
    const black = node.get('B'), white = node.get('W');
    const move = black || white;
    if (study) {
      const title = node.get('N')?.[0]?.trim();
      if (!frames.length || hasStudyContent(node)) {
        frames.push({
          board: [...board], point: null, annotations: annotations(node), dimmed, sgfNode,
          label: `ステップ${frames.length + 1}${title ? '　' + title : ''}`,
        });
        if (frames.length > maxMoves + 1) throw Error(`研究ステップは${maxMoves + 1}件まで読み込めます。`);
      }
      continue;
    }
    if (!move) {
      frames.at(-1).board = [...board];
      frames.at(-1).dimmed = dimmed;
      if (!setupOnly || frames.at(-1).sgfNode === undefined) {
        frames.at(-1).annotations = annotations(node);
        frames.at(-1).sgfNode = sgfNode;
      }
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
    const frame = { board: [...board], point: target, annotations: annotations(node), dimmed, sgfNode, label: target === null ? label + ' パス' : `${label} ${files[target % size]}${ranks[Math.floor(target / size)]}` };
    if (target === null) frame.pass = color;
    const remaining = recordedSeconds(node.get(black ? 'BL' : 'WL')?.[0]);
    if (remaining !== undefined) {
      frame.remainingSeconds = remaining;
      frame.inOvertime = node.has(black ? 'OB' : 'OW');
    }
    frames.push(frame);
    if (frames.length > maxMoves + 1) throw Error(`着手は${maxMoves}手まで読み込めます。`);
  }
  const outcome = renju && !study ? renjuOutcome(nodes.find(node => node.has('RE'))?.get('RE')?.[0]) : undefined;
  if (outcome && ['B', 'W'].includes(outcome.color)) {
    frames.at(-1).winningLine = renjuWinningLine(frames.at(-1), size, outcome.color);
  }
  return { game, size, files, ranks, frames, setupOnly, ...(study ? { study: true } : {}), outcome,
    names: { B: nodes[0].get('PB')?.[0], W: nodes[0].get('PW')?.[0] } };
}

function formatProperty(name, values) {
  const escapeText = value => value.replaceAll('\\', '\\\\').replaceAll(']', '\\]');
  const escaped = value => {
    if (name !== 'LB') return escapeText(value);
    const separator = value.indexOf(':');
    return escapeText(value.slice(0, separator + 1)) + escapeText(value.slice(separator + 1)).replaceAll(':', '\\:');
  };
  return values.length ? name + values.map(value => `[${escaped(value)}]`).join('') : '';
}

function rewriteProperties(source, edits) {
  const changes = [];
  for (const [node, properties] of edits) {
    let extra = '';
    for (const [name, values] of properties) {
      const encoded = formatProperty(name, values);
      const spans = node.spans.get(name) ?? [];
      if (!spans.length) extra += encoded;
      else spans.forEach((span, index) => changes.push({ ...span, text: index === 0 ? encoded : '' }));
    }
    if (extra) changes.push({ start: node.end, end: node.end, text: extra });
  }
  changes.sort((a, b) => b.start - a.start || b.end - a.end);
  for (const { start, end, text } of changes) source = source.slice(0, start) + text + source.slice(end);
  return source;
}

function placementLabel(value, type) {
  if (!value) return '';
  if (type === 'number') {
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw Error('数字は０以上の整数で入力してください。');
    return String(Number(value));
  }
  if (type === 'symbol' && value === '×') return value;
  if (type !== 'upper' && type !== 'lower') throw Error('ラベルの種類を確認してください。');
  if (!/^[A-Za-z]+$/.test(value)) throw Error('英番号はA～Zまたはa～zの文字で入力してください。');
  return type === 'upper' ? value.toUpperCase() : value.toLowerCase();
}

export function editStoneSgf(source, record, step, index, { tool, color = '', label = '' }) {
  if (!record.frames[step] || !Number.isInteger(index) || index < 0 || index >= record.size ** 2) throw Error('盤の交点を選んでください。');
  const labelLayer = ['label-number', 'label-upper', 'label-lower', 'label-symbol', 'label-eraser'].includes(tool);
  if (!labelLayer && (!['stone-pen', 'territory-pen', 'mark-pen', 'stone-eraser'].includes(tool) || !['', 'B', 'W', 'Bd', 'Wd'].includes(color))) throw Error('置物の設定を確認してください。');
  if (tool === 'stone-pen' && !record.setupOnly) throw Error('石の配置編集は研究用のSGFで使えます。');
  if (tool === 'territory-pen' && record.game !== 'go') throw Error('地の印は囲碁用です。');
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  source = source.slice(bom.length);
  const nodes = sgfMainLine(source);
  const { area, encode } = coordinateCodec(record.size);
  const coordinate = encode(index);
  const frame = record.frames[step];
  const node = nodes[frame.sgfNode];
  const edits = new Map([[node, new Map()]]);
  const properties = edits.get(node);
  const erasing = tool === 'stone-eraser';
  const baseColor = color.slice(0, 1);
  const half = color.endsWith('d');
  const placingTerritory = tool === 'territory-pen' && Boolean(baseColor);
  if (placingTerritory && !record.setupOnly && frame.board[index]) {
    throw Error('着手を記録したSGFでは、地は空点に置いてください。石を地に置き換えるには研究用SGFを使えます。');
  }

  function updatePoint(target, changes, property, add) {
    const values = [];
    for (const value of target.properties.get(property) ?? []) {
      if (!value) continue;
      const points = area(value);
      if (!points.includes(index)) values.push(value);
      else values.push(...points.filter(point => point !== index).map(encode));
    }
    if (add) values.push(coordinate);
    changes.set(property, values);
  }

  function updateStone(target, changes, before, after) {
    for (const [property, stone] of [['AB', 'B'], ['AW', 'W'], ['AE', '']]) {
      updatePoint(target, changes, property, before !== after && after === stone);
    }
  }

  function finish() {
    // Keep annotation-only research steps addressable after erasing their last item.
    if (record.study) for (const [editedNode, changes] of edits) {
      const remaining = studyProperties.some(name => (changes.get(name) ?? editedNode.properties.get(name))?.length);
      if (!remaining) changes.set('N', ['研究局面']);
    }
    return bom + rewriteProperties(source, edits);
  }

  function updateLabel(text) {
    const labels = (node.properties.get('LB') ?? []).filter(value => !value.startsWith(`${coordinate}:`));
    if (text) labels.push(`${coordinate}:${text}`);
    properties.set('LB', labels);
    // Imported MA crosses are treated as labels. LB can coexist with SQ, unlike MA.
    updatePoint(node, properties, 'MA', false);
  }

  if (labelLayer) {
    const text = tool === 'label-eraser' ? '' : placementLabel(label, tool.slice('label-'.length));
    updateLabel(text);
    return finish();
  }

  if (tool === 'stone-pen' || (record.setupOnly && (erasing || placingTerritory))) {
    const after = tool === 'stone-pen' ? baseColor : '';
    const before = record.frames[step - 1]?.board[index] ?? '';
    updateStone(node, properties, before, after);
    const next = record.frames[step + 1];
    if (next && after !== frame.board[index]) {
      const nextNode = nodes[next.sgfNode];
      const nextProperties = new Map();
      updateStone(nextNode, nextProperties, after, next.board[index]);
      edits.set(nextNode, nextProperties);
    }
  }
  if (record.game === 'go' && tool !== 'mark-pen') {
    updatePoint(node, properties, 'TB', tool === 'territory-pen' && baseColor === 'B');
    updatePoint(node, properties, 'TW', tool === 'territory-pen' && baseColor === 'W');
  }
  updatePoint(node, properties, 'SQ', tool === 'mark-pen');
  if (tool === 'mark-pen' || erasing) {
    for (const property of ['CR', 'SL', 'TR']) updatePoint(node, properties, property, false);
  }
  if (tool === 'mark-pen') {
    const mark = frame.annotations?.find(item => item.index === index);
    if (mark?.cross) updateLabel(mark.label ?? '×');
  }
  // DD is inherited in SGF. Preserve the display of later positions when changing this one.
  const dimPoints = frame => new Set(frame.dimmed ?? (frame.annotations ?? []).filter(mark => mark.territory).map(mark => mark.index));
  const equalPoints = (left, right) => left.size === right.size && [...left].every(point => right.has(point));
  const setDimming = (changes, points) => changes.set('DD', points.size ? [...points].sort((a,b) => a-b).map(encode) : ['']);
  if (tool !== 'mark-pen' || color) {
    const original = dimPoints(frame);
    const desired = new Set(original);
    if (half && !erasing) desired.add(index);
    else desired.delete(index);
    const solidGround = tool === 'territory-pen' && baseColor && !half;
    if (!equalPoints(original, desired) || (solidGround && frame.dimmed === undefined)) {
      setDimming(properties, desired);
      let inherited = desired;
      for (const following of record.frames.slice(step + 1)) {
        const nextNode = nodes[following.sgfNode];
        const previousDisplay = dimPoints(following);
        const changes = edits.get(nextNode) ?? new Map();
        if (!equalPoints(inherited, previousDisplay)) setDimming(changes, previousDisplay);
        if (changes.size) edits.set(nextNode, changes);
        inherited = previousDisplay;
        if (following.dimmed !== undefined) break;
      }
    }
  }
  return finish();
}

export function editStoneSgfMarker(source, record, step, indices, color) {
  const frame = record.frames[step];
  if (!frame || !indices.length || indices.some(index => !Number.isInteger(index) || index < 0 || index >= record.size ** 2)) {
    throw Error('盤の交点を選んでください。');
  }
  if (color !== '' && !markerColors.includes(color)) throw Error('マーカーの色を確認してください。');
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  source = source.slice(bom.length);
  const node = sgfMainLine(source)[frame.sgfNode];
  const { encode } = coordinateCodec(record.size);
  const coordinates = new Set(indices.map(encode));
  const values = (node.properties.get(markerProperty) ?? []).filter(value => !coordinates.has(value.split(':')[0]));
  if (color) values.push(...[...coordinates].map(coordinate => `${coordinate}:${color}`));
  const changes = new Map([[markerProperty, values]]);
  if (record.study && !values.length && !studyProperties.some(name => name !== markerProperty && node.properties.has(name))) {
    changes.set('N', ['研究局面']);
  }
  return bom + rewriteProperties(source, new Map([[node, changes]]));
}

export function exportStoneSgfGame(source) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  source = source.slice(bom.length);
  const annotations = ['C', 'N', 'DM', 'GB', 'GW', 'HO', 'UC', 'V', 'BM', 'DO', 'IT', 'TE',
    'AR', 'CR', 'DD', 'LB', 'LN', 'MA', 'SL', 'SQ', 'TR', 'TB', 'TW', markerProperty];
  const edits = sgfMainLine(source, true).map(node => [node,
    new Map(annotations.filter(name => node.properties.has(name)).map(name => [name, []]))]);
  return bom + rewriteProperties(source, edits);
}

export function exportStoneSgfPosition(record, step) {
  const frame = record.frames[step];
  if (!frame) throw Error('保存する局面がありません。');
  const { encode } = coordinateCodec(record.size);
  const properties = new Map([['GM', [record.game === 'renju' ? '4' : '1']], ['FF', ['4']], ['CA', ['UTF-8']], ['SZ', [String(record.size)]]]);
  for (const [property, color] of [['AB', 'B'], ['AW', 'W']]) {
    properties.set(property, frame.board.flatMap((stone, index) => stone === color ? [encode(index)] : []));
  }
  const marks = frame.annotations ?? [];
  properties.set('LB', marks.flatMap(mark => mark.label !== undefined ? [`${encode(mark.index)}:${mark.label}`] : []));
  properties.set('SQ', marks.filter(mark => mark.square).map(mark => encode(mark.index)));
  properties.set('MA', marks.filter(mark => mark.cross).map(mark => encode(mark.index)));
  properties.set(markerProperty, marks.filter(mark => mark.backgroundMarker).map(mark => `${encode(mark.index)}:${mark.backgroundMarker}`));
  if (frame.dimmed !== undefined) properties.set('DD', frame.dimmed.length ? frame.dimmed.map(encode) : ['']);
  for (const [property, color] of [['TB', 'B'], ['TW', 'W']]) {
    if (record.game === 'go') properties.set(property, marks.filter(mark => mark.territory === color).map(mark => encode(mark.index)));
  }
  return '(;' + [...properties].map(([name, values]) => formatProperty(name, values)).join('') + ')';
}
