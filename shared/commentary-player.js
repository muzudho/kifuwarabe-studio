import { addReplayNavigation, replayKeyframes, seekReplay } from './replay-navigation.js';
import { commentaryKeyframes } from './commentary-markdown.js';
export { commentarySegments as viewerSegments } from './commentary-markdown.js';

function formatClockTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const formatted = remainder.toLocaleString('ja-JP', { maximumFractionDigits: 6, useGrouping: false });
  return `${minutes ? `${minutes}分` : ''}${remainder || !minutes ? `${formatted}秒` : ''}`;
}

export function replayMoveLabel(frame, label = frame.label) {
  const time = [];
  if (frame.elapsedSeconds !== undefined) time.push(`消費 ${formatClockTime(frame.elapsedSeconds)}`);
  if (frame.remainingSeconds !== undefined) {
    time.push(`${frame.inOvertime ? '秒読み残り' : '残り'} ${formatClockTime(frame.remainingSeconds)}`);
  }
  return time.length ? `${label}（${time.join('・')}）` : label;
}

export function boardDiagram(record, current) {
  const { files, ranks, frames, size } = record;
  const frame = frames[current];
  if (record.game === 'chess') {
    const rows = ranks.map((rank, row) => `${rank}  ${frame.board.slice(row * size, (row + 1) * size).map(piece => piece || '.').join(' ')}`);
    return [...rows, `   ${files.join(' ')}`, '', `FEN: ${frame.fen}`].join('\n');
  }
  const border = `   +${'-'.repeat(size * 2 + 1)}+`;
  const rows = ranks.map((rank, row) => `${String(rank).padStart(2)} | ${frame.board.slice(row * size, (row + 1) * size)
    .map((stone, column) => stone === 'B' ? (frame.point === row * size + column ? 'X' : 'x')
      : stone === 'W' ? (frame.point === row * size + column ? 'O' : 'o') : '.').join(' ')} |`);
  return [border, ...rows, border, `     ${files.join(' ')}`].join('\n');
}

export { replayStart } from './replay-navigation.js';

export function viewerKeyframes(model, max) {
  return replayKeyframes(commentaryKeyframes(model.pieces, max), { min: 0, max });
}

export function showReplayFrame(board, notes, current, link, motion) {
  const marked = link?.closest('[data-replay-file], [data-replay-rank]') ?? notes.find(note =>
    note.steps.includes(current) && (note.node.dataset.replayFile || note.node.dataset.replayRank))?.node;
  board.show(current, marked && board.resolve(marked.dataset.replayFile, marked.dataset.replayRank), motion);
}

export function mountReplayControls(root, { current, max, marks = [], segments, stepOffset, labelFor, copy, onMove }) {
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(max);
  slider.step = '1';
  slider.value = String(current);
  slider.disabled = max === 0;
  slider.setAttribute('aria-label', '盤の局面');
  const buttons = [[-1, '◀', '前の局面'], [1, '▶', '次の局面']].map(([delta, text, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => seekReplay(slider, Number(slider.value) + delta, { animate: true }));
    return button;
  });
  const [back, forward] = buttons;
  root.replaceChildren(...buttons, slider, copy.button, copy.status);
  const keyframes = segments ? segments.map(segment => segment.start) : marks;
  const refreshMarks = addReplayNavigation(slider, back, forward, keyframes, { labelFor, segments, stepOffset });
  const sync = () => {
    back.disabled = Number(slider.value) === 0;
    forward.disabled = Number(slider.value) === max;
    slider.setAttribute('aria-valuetext', labelFor(Number(slider.value)));
  };
  sync();
  let keyboardStep = false;
  slider.addEventListener('keydown', event => {
    keyboardStep = !event.repeat && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key);
  });
  slider.addEventListener('keyup', () => { keyboardStep = false; });
  slider.addEventListener('blur', () => { keyboardStep = false; });
  slider.addEventListener('pointerdown', () => { keyboardStep = false; });
  slider.addEventListener('input', event => {
    sync();
    const animate = event.detail?.animate === true || (event.isTrusted && keyboardStep);
    keyboardStep = false;
    onMove(Number(slider.value), { animate });
  });
  return { slider, refreshMarks };
}
