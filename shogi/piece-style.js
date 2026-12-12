import { copyDiagram } from './diagram.js';
import { iconNotation, prepareArticleNotation } from './shogi-notation.js';
import { pieceIcon } from './shogi-piece-icons.js';
import { createShogiPieceSwitch, readShogiPieceMode } from './shogi-piece-switch.js';

function appendHandCount(slot, count) {
  if (count <= 1) return;
  const label = document.createElement('span');
  label.className = 'shogi-hand-count';
  label.textContent = '×' + count;
  slot.append(label);
}

export const pieceStyle = {
  icon: pieceIcon,
  appendHandCount,
  copyDiagram,
  notation: iconNotation,
  prepareNotation: prepareArticleNotation,
  createSwitch: createShogiPieceSwitch,
  initialIcons(url) {
    const requested = url.searchParams.get('piece');
    return requested === 'chess' || (requested !== 'shogi' && readShogiPieceMode() === 'icons');
  },
};
