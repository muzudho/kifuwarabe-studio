export function createBoardGuide({ cells, columns, files, ranks }) {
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
      for (let i = file; i < cells.length; i += columns) mark(cells[i], 'board-guide-file');
    }
    if (ranks[rank]) {
      mark(ranks[rank], 'board-guide-coordinate');
      for (let i = rank * columns; i < (rank + 1) * columns; i++) mark(cells[i], 'board-guide-rank');
    }
  };
}
