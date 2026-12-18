export function createPassNotice(grid) {
  const document = grid.ownerDocument;
  const href = new URL('./pass-notice.css', import.meta.url).href;
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = href;
    document.head.append(style);
  }

  const overlay = document.createElement('div');
  overlay.className = 'commentary-pass-notice';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  const label = document.createElement('span');
  overlay.append(label);
  grid.append(overlay);

  return color => {
    overlay.hidden = color !== 'B' && color !== 'W';
    if (overlay.hidden) return;
    overlay.dataset.color = color;
    label.textContent = color === 'B' ? '黒パス' : '白パス';
  };
}
