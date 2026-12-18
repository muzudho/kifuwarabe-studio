function createBoardNotice(grid, className) {
  const document = grid.ownerDocument;
  const href = new URL('./pass-notice.css', import.meta.url).href;
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = href;
    document.head.append(style);
  }

  const overlay = document.createElement('div');
  overlay.className = className;
  if (className === 'commentary-result-notice') overlay.setAttribute('role', 'status');
  else overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  const label = document.createElement('span');
  overlay.append(label);
  grid.append(overlay);

  return (text, color) => {
    overlay.hidden = !text;
    if (overlay.hidden) return;
    overlay.dataset.color = color;
    label.textContent = text;
  };
}

export function createPassNotice(grid) {
  const show = createBoardNotice(grid, 'commentary-pass-notice');
  return color => show(color === 'B' ? '黒パス' : color === 'W' ? '白パス' : '', color);
}

export function createResultNotice(grid) {
  const show = createBoardNotice(grid, 'commentary-result-notice');
  return result => show(result?.text, result?.color);
}
