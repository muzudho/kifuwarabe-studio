export function createBoardGuide({ cells, columns, files, ranks, crossLines = true }) {
  if (!document.getElementById('board-guide-style')) {
    const style = document.createElement('link');
    style.id = 'board-guide-style';
    style.rel = 'stylesheet';
    style.href = new URL('./board-guide.css', import.meta.url).href;
    document.head.append(style);
  }

  let previous;
  let active = [];
  return (index, axes) => {
    const destination = cells[index] && !cells[index].hidden;
    const file = axes?.file ?? (destination ? index % columns : -1);
    const rank = axes?.rank ?? (destination ? Math.floor(index / columns) : -1);
    const guide = `${index}:${file}:${rank}`;
    if (guide === previous) return;
    previous = guide;
    for (const [element, name] of active) element.classList.remove(name);
    active = [];
    function mark(element, name) {
      if (!element || element.hidden) return;
      element.classList.add(name);
      active.push([element, name]);
    }
    if (destination) mark(cells[index], 'board-guide-destination');
    if (files[file]) {
      mark(files[file], 'board-guide-coordinate');
      if (crossLines) for (let i = file; i < cells.length; i += columns) mark(cells[i], 'board-guide-file');
    }
    if (ranks[rank]) {
      mark(ranks[rank], 'board-guide-coordinate');
      if (crossLines) for (let i = rank * columns; i < (rank + 1) * columns; i++) mark(cells[i], 'board-guide-rank');
    }
  };
}

function svgElement(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

export function createReplayGuideLines(grid, { columns, rows, pieces, resizeTargets = [] }) {
  const overlay = svgElement('svg', {
    class: 'replay-guide-lines', 'aria-hidden': 'true', viewBox: `0 0 ${columns} ${rows}`,
    preserveAspectRatio: 'none',
  });
  const dashed = svgElement('path', { class: 'replay-guide-dashed', 'vector-effect': 'non-scaling-stroke' });
  const heads = svgElement('path', { class: 'replay-guide-heads', 'vector-effect': 'non-scaling-stroke' });
  overlay.append(dashed, heads);
  grid.append(overlay);

  const valid = index => Number.isInteger(index) && index >= 0 && index < columns * rows;
  let redraw;
  if (resizeTargets.length) {
    const observer = new ResizeObserver(() => {
      if (overlay.isConnected) redraw?.();
      else observer.disconnect();
    });
    for (const target of [grid, ...resizeTargets]) observer.observe(target);
  }

  function draw(frame, point, axes, dropOrigin) {
    const lines = [];
    const arrows = [];
    if (pieces) {
      const { from, point: to } = frame;
      let origin;
      if (valid(from) && from !== to) {
        origin = { x: from % columns + 0.5, y: Math.floor(from / columns) + 0.5 };
      } else if (dropOrigin) {
        // The slot remains in the tray even when the last piece of that kind was used.
        const board = overlay.getBoundingClientRect();
        const slot = dropOrigin.getBoundingClientRect();
        if (board.width && board.height && slot.width && slot.height) {
          origin = {
            x: (slot.left + slot.width / 2 - board.left) / board.width * columns,
            y: (slot.top + slot.height / 2 - board.top) / board.height * rows,
          };
        }
      }
      if (origin && valid(to)) {
        const { x, y } = origin;
        const dx = to % columns + 0.5 - x;
        const dy = Math.floor(to / columns) + 0.5 - y;
        const length = Math.hypot(dx, dy);
        const ux = dx / length;
        const uy = dy / length;
        const tipX = x + dx - ux * 0.27;
        const tipY = y + dy - uy * 0.27;
        const baseX = tipX - ux * 0.24;
        const baseY = tipY - uy * 0.24;
        lines.push(`M ${x} ${y} L ${tipX} ${tipY}`);
        arrows.push(`M ${baseX - uy * 0.14} ${baseY + ux * 0.14} L ${tipX} ${tipY} L ${baseX + uy * 0.14} ${baseY - ux * 0.14}`);
      }
    } else {
      const file = axes?.file ?? (valid(point) ? point % columns : -1);
      const rank = axes?.rank ?? (valid(point) ? Math.floor(point / columns) : -1);
      if (file >= 0) lines.push(`M ${file + 0.5} 0 V ${rows}`);
      if (rank >= 0) lines.push(`M 0 ${rank + 0.5} H ${columns}`);
    }
    dashed.setAttribute('d', lines.join(' '));
    heads.setAttribute('d', arrows.join(' '));
  }
  return (frame, point, axes, dropOrigin) => {
    redraw = () => draw(frame, point, axes, dropOrigin);
    redraw();
  };
}
