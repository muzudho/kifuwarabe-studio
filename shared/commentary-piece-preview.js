const markSelector = 'button[data-edit-piece]';
const selectedHighlight = 'studio-selected-piece';
const hoveredHighlight = 'studio-hovered-piece';

export function connectPiecePreview(preview, overlay, pieceFor) {
  const caption = overlay.querySelector('span');
  const text = overlay.querySelector('textarea');
  const highlights = globalThis.CSS?.highlights;
  let marks = [];
  let hovered;

  function highlight(name, mark, priority = 0) {
    if (!highlights) return;
    highlights.delete(name);
    if (!mark || mark.closest('.commentary-end-point')) return;
    const next = marks[marks.indexOf(mark) + 1];
    const range = new Range();
    range.setStartAfter(mark);
    if (next) range.setEndBefore(next.closest('.commentary-end-point') ?? next);
    else range.setEnd(preview, preview.childNodes.length);
    const selection = new Highlight(range);
    selection.priority = priority;
    highlights.set(name, selection);
  }

  function show(mark) {
    if (mark?.getAttribute('aria-current') === 'true') mark = null;
    const piece = mark && pieceFor(Number(mark.dataset.editPiece));
    if (!piece) mark = null;
    if (hovered === mark) return;
    hovered?.removeAttribute('data-piece-hover');
    hovered = mark;
    highlight(hoveredHighlight, mark, 1);
    overlay.hidden = !mark;
    if (!mark) return;
    mark.setAttribute('data-piece-hover', '');
    caption.textContent = mark.textContent + ' プレビュー';
    text.value = piece.text;
    text.scrollTop = 0;
  }

  function buttonAt(target) {
    return target?.closest?.(markSelector) ?? null;
  }

  preview.addEventListener('pointerover', event => {
    if (event.pointerType !== 'touch') show(buttonAt(event.target));
  });
  preview.addEventListener('pointerout', event => {
    if (event.pointerType !== 'touch') show(buttonAt(event.relatedTarget));
  });
  preview.addEventListener('focusin', event => {
    if (event.target.matches(':focus-visible')) show(buttonAt(event.target));
  });
  preview.addEventListener('focusout', event => {
    if (hovered === buttonAt(event.target)) show(null);
  });
  preview.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') show(buttonAt(event.target));
  });
  preview.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') show(null);
  });
  preview.addEventListener('pointercancel', () => show(null));

  return () => {
    show(null);
    marks = [...preview.querySelectorAll(markSelector)];
    highlight(selectedHighlight, marks.find(mark => mark.getAttribute('aria-current') === 'true'));
  };
}
