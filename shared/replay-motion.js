const pieceTime = 180;
const stoneTime = 230;
const rapidStepWindow = 275;

function center(node) {
  const { left, top, width, height } = node.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

function translated(x, y) {
  return `${x}px ${y}px`;
}

export function createReplayMotion({ game, frames, grid, cells, trays, handOrder, tokenSelector }) {
  const pieces = game === 'chess' || game === 'shogi';
  const duration = pieces ? pieceTime : stoneTime;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let previous;
  let lastChange = -Infinity;
  const active = new Map();
  const handSlot = code => trays[code[0]]?.children[handOrder.indexOf(code.slice(1))];

  function clearToken(node, temporary) {
    node.classList.remove('commentary-moving-token');
    if (temporary) node.remove();
  }

  function stop() {
    for (const [node, { animation, temporary }] of active) {
      clearToken(node, temporary);
      animation.cancel();
    }
    active.clear();
  }

  function start(target, origin, curved, temporary = false) {
    if (!target?.animate) return;
    const destination = center(target);
    const x = origin.x - destination.x;
    const y = origin.y - destination.y;
    let node = target;
    if (temporary) {
      // On an undo to an occupied hand slot, the other pieces stay visible.
      const { width, height } = target.getBoundingClientRect();
      node = target.cloneNode(true);
      node.setAttribute('aria-hidden', 'true');
      Object.assign(node.style, { position: 'absolute', inset: '0', margin: 'auto', width: `${width}px`, height: `${height}px` });
      target.parentElement.append(node);
    }
    const end = { translate: '0px 0px' };
    const keyframes = curved
      ? [
          { translate: translated(x, y), scale: '1.25', opacity: 0.55, offset: 0 },
          { translate: translated(x * .57 + 14, y * .76 - 15), scale: '1.12', opacity: 1, offset: .42 },
          { translate: translated(x * .15 + 8, y * .17 - 9), scale: '1.03', offset: .8 },
          { ...end, scale: '1', offset: 1 },
        ]
      : [{ translate: translated(x, y) }, end];
    node.classList.add('commentary-moving-token');
    const animation = node.animate(keyframes, { duration, easing: 'cubic-bezier(.2,.65,.35,1)' });
    active.set(node, { animation, temporary });
    const clear = () => {
      if (active.get(node)?.animation !== animation) return;
      active.delete(node);
      clearToken(node, temporary);
    };
    animation.onfinish = clear;
    animation.oncancel = clear;
  }

  // Snapshot the starting positions before the new position replaces their DOM nodes.
  function prepare(step, animate) {
    const prior = previous;
    previous = step;
    const now = performance.now();
    const rapid = now - lastChange < rapidStepWindow;
    if (prior !== undefined) lastChange = now;
    stop();
    if (!animate || reduced?.matches || prior === undefined || Math.abs(step - prior) !== 1 || rapid) return;

    const forward = step > prior;
    const played = frames[Math.max(step, prior)];
    const to = played.point;
    if (!Number.isInteger(to) || !cells[to] || !played.board[to]) return;

    const motions = [];
    if (pieces && Number.isInteger(played.from)) {
      for (const { from, to: end } of [{ from: played.from, to }, ...(played.rook ? [played.rook] : [])]) {
        const origin = cells[forward ? from : end]?.querySelector(tokenSelector);
        if (origin) motions.push({ index: forward ? end : from, origin: center(origin), curved: false });
      }
    } else if (game === 'shogi') {
      const code = played.board[to];
      const origin = (forward ? handSlot(code) : cells[to])?.querySelector(tokenSelector);
      if (origin) motions.push({ index: to, hand: forward ? undefined : code, origin: center(origin), curved: true,
        temporary: !forward && Boolean(played.hands[code[0]][code.slice(1)]) });
    } else if (forward && !pieces) {
      // Start just beyond the edge near the player, with a short arc towards the intersection.
      const board = grid.getBoundingClientRect();
      const target = center(cells[to]);
      const isBlack = played.board[to] === 'B';
      const fromBelow = isBlack && board.bottom + 12 < document.documentElement.clientHeight;
      const midpoint = (board.left + board.right) / 2;
      const x = target.x < midpoint ? board.right - board.width * .17 : board.left + board.width * .17;
      const y = fromBelow ? board.bottom + 12 : Math.max(0, board.top - 12);
      motions.push({ index: to, origin: { x, y }, curved: true });
    }
    return () => motions.forEach(({ index, hand, origin, curved, temporary }) => {
      const destination = (hand ? handSlot(hand) : cells[index])?.querySelector(tokenSelector);
      start(destination, origin, curved, temporary);
    });
  }

  return { prepare };
}
