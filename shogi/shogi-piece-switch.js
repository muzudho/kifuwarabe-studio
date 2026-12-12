import { pieceIcon } from './shogi-piece-icons.js';

const cookieName = 'kifuwarabe_studio_shogi_pieces';
const choices = [['kanji', '漢字で表示 / Kanji'], ['icons', 'アイコンで表示 / Icons']];

export function readShogiPieceMode() {
  return document.cookie.split(';').some(value => value.trim() === `${cookieName}=icons`) ? 'icons' : 'kanji';
}

export function createShogiPieceSwitch(initialMode, onModeChange) {
  const controls = document.createElement('div');
  controls.className = 'shogi-piece-switch';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', '駒の表示 / Piece style');
  for (const [mode, label] of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.setAttribute('aria-pressed', String(mode === initialMode));
    if (mode === 'icons') button.innerHTML = pieceIcon('歩');
    else button.textContent = '歩';
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      document.cookie = `${cookieName}=${mode}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
      for (const choice of controls.children) choice.setAttribute('aria-pressed', String(choice === button));
      onModeChange(mode);
    });
    controls.append(button);
  }
  return controls;
}
