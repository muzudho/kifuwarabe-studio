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

  function stop() {
    for (const [node, animation] of active) {
      node.classList.remove('commentary-moving-token');
      animation.cancel();
    }
    active.clear();
  }

  function start(index, origin, curved) {
    const node = cells[index]?.querySelector(tokenSelector);
    if (!node?.animate) return;
    const target = center(node);
    const x = origin.x - target.x;
    const y = origin.y - target.y;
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
    active.set(node, animation);
    const clear = () => {
      if (active.get(node) !== animation) return;
      active.delete(node);
      node.classList.remove('commentary-moving-token');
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
    } else if (forward && game === 'shogi') {
      const code = played.board[to];
      const slot = trays[code[0]]?.children[handOrder.indexOf(code.slice(1))];
      const origin = slot?.querySelector(tokenSelector);
      if (origin) motions.push({ index: to, origin: center(origin), curved: true });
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
    return () => motions.forEach(({ index, origin, curved }) => start(index, origin, curved));
  }

  return { prepare };
}
