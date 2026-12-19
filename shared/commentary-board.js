import { createReplayMotion } from './replay-motion.js';
import { createBoardGuide, createReplayGuideLines } from './board-guide.js?v=replay-move-guide';
import { createPassNotice, createResultNotice } from './pass-notice.js';

const chessGlyphs = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const markerNames = { pink: '桃色', yellow: '黄色', lime: '黄緑', cyan: '水色' };

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content) node.textContent = content;
  return node;
}

export function mountCommentaryBoard(root, record, { icons = false, onPick, pieceStyle }) {
  const { game, size, files, ranks, names, edges } = record;
  const columns = files.length;
  const rows = ranks.length;
  const shogi = game === 'shogi';
  const renju = game === 'renju';
  const chess = game === 'chess';
  const frame = element('div', shogi ? 'shogi-board-frame' : 'commentary-go-frame');
  if (renju) frame.classList.add('commentary-renju-frame');
  if (chess) frame.classList.add('commentary-chess-frame');
  frame.style.setProperty('--board-size', size);
  frame.style.setProperty('--board-columns', columns);
  frame.style.setProperty('--board-rows', rows);
  const fileAxis = element('div', shogi ? 'shogi-file-labels' : 'commentary-go-files');
  const rankAxis = element('div', shogi ? 'shogi-rank-labels' : 'commentary-go-ranks');
  const fileLabels = files.map(file => element('span', '', file));
  const rankLabels = ranks.map((rank, index) => element('span', '', shogi && icons ? String.fromCharCode(65 + index) : rank));
  fileAxis.append(...fileLabels);
  rankAxis.append(...rankLabels);
  const grid = element('div', shogi ? 'shogi-static' : 'commentary-go-grid');
  if (chess) grid.classList.add('commentary-chess-grid');
  grid.setAttribute('aria-label', shogi ? '将棋盤' : chess ? 'チェス盤' : renju ? '15路の連珠盤' : '碁盤');
  grid.setAttribute('role', 'group');
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const cell = element('span', shogi ? 'commentary-shogi-square' : chess ? 'commentary-chess-square' : 'go-point');
    if (shogi) cell.setAttribute('role', 'cell');
    else if (!onPick) cell.setAttribute('role', 'img');
    if (chess) {
      cell.dataset.squareColor = (index % columns + Math.floor(index / columns)) % 2 ? 'dark' : 'light';
    }
    if (!shogi && !chess) {
      const x = index % columns, y = Math.floor(index / columns);
      if (x === 0 && (edges?.left ?? true)) cell.classList.add('go-edge-left');
      if (x === columns - 1 && (edges?.right ?? true)) cell.classList.add('go-edge-right');
      if (y === 0 && (edges?.top ?? true)) cell.classList.add('go-edge-top');
      if (y === rows - 1 && (edges?.bottom ?? true)) cell.classList.add('go-edge-bottom');
      const axes = size === 19 ? [3, 9, 15] : size === 13 ? [3, 6, 9] : size === 9 ? [2, 4, 6] : [];
      const fileIndex = 'ABCDEFGHJKLMNOPQRST'.indexOf(files[x]);
      const rankIndex = size - Number(ranks[y]);
      const star = renju
        ? (x === 7 && y === 7) || ([3, 11].includes(x) && [3, 11].includes(y))
        : axes.includes(fileIndex) && axes.includes(rankIndex);
      if (star) cell.append(element('i', 'commentary-hoshi'));
    }
    return cell;
  });
  const targets = onPick ? cells.map((cell, index) => {
    const button = element('button', 'commentary-board-target');
    button.type = 'button';
    button.tabIndex = index === 0 ? 0 : -1;
    button.setAttribute('aria-pressed', 'false');
    cell.append(button);
    return button;
  }) : [];
  let tabPoint = 0;
  let pickedPoint;
  function setTabPoint(index) {
    targets[tabPoint].tabIndex = -1;
    targets[index].tabIndex = 0;
    tabPoint = index;
  }
  for (const [index, button] of targets.entries()) {
    button.addEventListener('focus', () => setTabPoint(index));
    button.addEventListener('click', () => onPick(index));
    button.addEventListener('keydown', event => {
      const column = index % size;
      const row = Math.floor(index / size);
      const destinations = {
        ArrowLeft: column ? index - 1 : index,
        ArrowRight: column < size - 1 ? index + 1 : index,
        ArrowUp: row ? index - size : index,
        ArrowDown: row < size - 1 ? index + size : index,
        Home: index - column,
        End: index - column + size - 1,
      };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      targets[destinations[event.key]].focus({ preventScroll: true });
    });
  }
  grid.append(...cells);
  frame.append(fileAxis, grid, rankAxis);
  const trays = {};
  if (shogi) {
    for (const [side, align, label] of [['-', 'white', '後手'], ['+', 'black', '先手']]) {
      const holder = element('div', `shogi-board-hand shogi-board-hand--${align}`);
      const tray = element('div', 'shogi-hand-tray commentary-hand');
      tray.dataset.side = align;
      const title = element('strong', 'shogi-hand-title', `${label}${names[side] ? ` ${names[side]}` : ''} の駒台`);
      title.title = title.textContent;
      const row = element('div', 'commentary-hand-row');
      tray.append(title, row);
      holder.append(tray);
      frame.append(holder);
      trays[side] = row;
    }
  }
  root.replaceChildren(frame);
  const guide = createBoardGuide({ cells, columns, files: fileLabels, ranks: rankLabels, crossLines: false });
  const guideLines = createReplayGuideLines(grid, { columns, rows, pieces: shogi || chess,
    resizeTargets: shogi ? [frame, ...Object.values(trays)] : [] });
  const passNotice = !shogi && !chess ? createPassNotice(grid) : null;
  const resultNotice = game !== 'go' ? createResultNotice(grid) : null;

  function piece(code) {
    const label = record.pieces[code.slice(1)];
    const node = element('i', 'shogi-board-piece');
    node.setAttribute('aria-label', label);
    if (code[0] === '-') node.classList.add('white');
    if (/^[玉飛角竜馬]$/.test(label)) node.classList.add('shogi-major');
    if (/^[と杏圭全竜馬]$/.test(label)) node.classList.add('shogi-promoted');
    if (icons) {
      node.classList.add('shogi-icon-mode');
      node.innerHTML = pieceStyle.icon(label);
    } else node.append(element('span', '', label));
    return node;
  }

  function resolve(file, rank) {
    const x = file ? files.indexOf(chess ? String(file).toLowerCase() : String(file).toUpperCase()) : -1;
    let y = rank ? ranks.indexOf(String(rank).toUpperCase()) : -1;
    if (shogi && y < 0 && /^[1-9]$/.test(rank || '')) y = Number(rank) - 1;
    if (shogi && y < 0 && /^[a-i]$/i.test(rank || '')) y = String(rank).toLowerCase().charCodeAt(0) - 97;
    if ((file && x < 0) || (rank && y < 0) || (!file && !rank)) return null;
    return { file: x, rank: y, point: x < 0 || y < 0 ? -1 : y * columns + x };
  }

  function coordinates(index) {
    if (!cells[index]) return null;
    return { file: files[index % columns], rank: rankLabels[Math.floor(index / columns)].textContent };
  }

  function selectPoint(index) {
    targets[pickedPoint]?.setAttribute('aria-pressed', 'false');
    targets[index]?.setAttribute('aria-pressed', 'true');
    if (targets[index]) setTabPoint(index);
    pickedPoint = index;
  }

  function setBackgroundMarker(index, color) {
    const cell = cells[index];
    const existing = cell?.querySelector('.commentary-board-marker');
    if (!color) {
      existing?.remove();
      return;
    }
    if (!cell) return;
    const marker = existing ?? element('span', 'commentary-board-marker');
    marker.dataset.color = color;
    marker.setAttribute('aria-hidden', 'true');
    if (!existing) cell.prepend(marker);
  }

  const tokenSelector = shogi ? '.shogi-board-piece' : chess ? '.commentary-chess-piece' : '.commentary-stone';
  const motion = createReplayMotion({ game, frames: record.frames, grid, cells, trays, handOrder: record.handOrder, tokenSelector });
  let previous;
  function show(step, location, { animate = false } = {}) {
    const current = record.frames[step];
    if (current !== previous) {
      const playMotion = motion.prepare(step, animate);
      for (const [index, cell] of cells.entries()) {
        const code = current.board[index];
        const chessCode = chess && code.toLowerCase();
        const chessWhite = chess && code !== chessCode;
        const label = code ? (shogi ? `${code[0] === '+' ? '先手' : '後手'} ${record.pieces[code.slice(1)]}`
          : chess ? `${chessWhite ? '白' : '黒'}の${record.pieces[chessCode]}` : code === 'B' ? '黒石' : '白石') : '空';
        const { file, rank } = coordinates(index);
        (targets[index] ?? cell).setAttribute('aria-label', `${file}${rank} ${label}`);
        if (previous && code === previous.board[index]) continue;
        cell.querySelector(tokenSelector)?.remove();
        if (code) {
          const token = shogi ? piece(code) : chess
            ? element('span', `commentary-chess-piece${chessWhite ? ' chess-piece-light' : ''}`, chessGlyphs[chessCode] + '\uFE0E')
            : element('i', `commentary-stone stone-${code}`);
          token.setAttribute('aria-hidden', 'true');
          cell.append(token);
        }
      }
      if (!shogi && !chess) {
        const dimmed = new Set(current.dimmed ?? []);
        const winningLine = new Set(current.winningLine ?? []);
        for (const [index, cell] of cells.entries()) {
          cell.querySelector('.commentary-stone')?.classList.toggle('commentary-stone-dimmed', dimmed.has(index));
          if (renju) cell.classList.toggle('renju-winning-line', winningLine.has(index));
        }
        grid.querySelectorAll('.commentary-study-mark, .commentary-board-marker').forEach(mark => mark.remove());
        for (const { index, label, square, territory, cross, backgroundMarker } of current.annotations ?? []) {
          const text = cross ? '×' : label;
          const target = targets[index] ?? cells[index];
          const { file, rank } = coordinates(index);
          const color = current.board[index];
          if (backgroundMarker) setBackgroundMarker(index, backgroundMarker);
          if (text || square || territory) {
            const mark = element('span', 'commentary-study-mark', text);
            if (square) mark.classList.add('commentary-study-square');
            if (territory) mark.dataset.territory = territory;
            if (cross || text === '×') mark.classList.add('commentary-study-cross');
            if (current.dimmed !== undefined) mark.dataset.dimmed = String(dimmed.has(index));
            mark.setAttribute('aria-hidden', 'true');
            if (color && (text || square)) mark.dataset.stone = color;
            cells[index].append(mark);
          }
          target.setAttribute('aria-label', `${file}${rank} ${color === 'B' ? '黒石' : color === 'W' ? '白石' : '空'}${text ? ` ${text}` : ''}${territory ? ` ${territory === 'W' ? '白' : '黒'}地の印` : ''}${backgroundMarker ? ` ${markerNames[backgroundMarker]}マーカー` : ''}`);
        }
      }
      if (shogi) for (const side of ['-', '+']) {
        const row = trays[side];
        row.replaceChildren(...record.handOrder.map(code => {
          const slot = element('span', 'commentary-hand-slot');
          const count = current.hands[side][code] || 0;
          if (count) {
            const item = piece(side + code);
            item.classList.add('shogi-hand-piece');
            slot.append(item);
            pieceStyle.appendHandCount(slot, count);
          }
          return slot;
        }));
        if (!record.handOrder.some(code => current.hands[side][code])) row.append(element('span', 'shogi-hand-empty', '持ち駒なし'));
      }
      previous = current;
      playMotion?.();
    }
    const point = location ? location.point : current.point ?? -1;
    guide(point, location);
    let dropOrigin;
    if (shogi && step > 0 && current.from == null && Number.isInteger(current.point)) {
      const code = current.board[current.point];
      const side = code?.[0];
      const kind = code?.slice(1);
      const formerCount = record.frames[step - 1].hands[side]?.[kind] ?? 0;
      const remainingCount = current.hands[side]?.[kind] ?? 0;
      if (formerCount > remainingCount) dropOrigin = trays[side]?.children[record.handOrder.indexOf(kind)];
    }
    guideLines(current, point, location, dropOrigin);
    const result = step === record.frames.length - 1 ? record.outcome : undefined;
    resultNotice?.(shogi && icons && result?.englishText ? { ...result, text: result.englishText } : result);
    passNotice?.(resultNotice && result ? undefined : current.pass);
  }
  return { frame, grid, cells, resolve, coordinates, selectPoint, setBackgroundMarker, show };
}

export function ensureCommentaryBoardStyles() {
  const href = new URL('./commentary-board.css', import.meta.url).href;
  if ([...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = href;
  document.head.append(style);
}
