import markdownIt from './vendor/markdown-it-15.esm.min.js';
import { readMoveReferences } from './position-notes.js';

export const boardId = 'replay-board';
export const replayKey = 'game';
const coordinate = String.raw`[\p{L}\p{N}]{1,8}`;
const spanStart = new RegExp(String.raw`^<span data-replay-at="(game:\d+(?: game:\d+)*|)"(?: data-replay-file="(${coordinate})")?(?: data-replay-rank="(${coordinate})")?(?: data-replay-keyframe="(\d+)")?>`, 'u');
const linkStart = /^<a href="#replay-board" data-replay-ply="(\d+)">/;
const markdown = markdownIt('commonmark', { html: false }).disable('image');
const previewPointStart = /^<commentary-point (\d+)\/>/;

// No arbitrary HTML is passed through. Only the exact inline syntax used by the editor is accepted.
markdown.inline.ruler.before('html_inline', 'commentary_tag', (state, silent) => {
  if (state.src[state.pos] !== '<') return false;
  const remain = state.src.slice(state.pos);
  const match = spanStart.exec(remain) || linkStart.exec(remain) || /^<\/(?:a|span)>/.exec(remain);
  if (!match) return false;
  if (!silent) {
    const token = state.push('commentary_tag', '', 0);
    token.content = match[0];
    token.meta = { start: state.pos, end: state.pos + match[0].length };
  }
  state.pos += match[0].length;
  return true;
});
markdown.renderer.rules.commentary_tag = (tokens, index) => tokens[index].content;
markdown.inline.ruler.before('html_inline', 'commentary_point', (state, silent) => {
  if (!state.env.editModel || state.src[state.pos] !== '<') return false;
  const point = previewPointStart.exec(state.src.slice(state.pos));
  if (!point) return false;
  const [, pieceIndex] = point;
  if (!state.env.editModel.pieces[pieceIndex]) return false;
  if (!silent) state.push('commentary_point', '', 0).meta = { pieceIndex };
  state.pos += point[0].length;
  return true;
});
markdown.renderer.rules.commentary_point = (tokens, index, _, env) => {
  const { pieceIndex } = tokens[index].meta;
  const piece = env.editModel.pieces[pieceIndex];
  const active = piece === env.selectedPiece;
  const id = env.editorIds.get(piece);
  const excerpt = commentaryExcerpt(piece);
  return editMark(pieceIndex, id, `編集「${excerpt}」`, active);
};

function editMark(pieceIndex, id, description, active) {
  const label = markdown.utils.escapeHtml(`#${id} ${description}`);
  return `<button type="button" id="commentary-edit-${id}" class="commentary-edit-mark" data-edit-piece="${pieceIndex}" aria-label="${label}" title="${label}"${active ? ' aria-current="true"' : ''}>#${id}</button>`;
}

export function emptyPiece(text = '', at = []) { return { kind: 'text', text, at }; }

function readPieces(text) {
  const tags = markdown.parseInline(text, {})[0].children.filter(token => token.type === 'commentary_tag');
  let scope = null;
  let link = null;
  let start = 0;
  const pieces = [];
  const append = end => {
    if (end <= start) return;
    const steps = scope?.at.length ? scope.at : [];
    if (!steps.length && link !== null) steps.push(link);
    const piece = { text: text.slice(start, end), at: steps, file: scope?.file, rank: scope?.rank, jump: link ?? undefined };
    if (steps.includes(scope?.keyframe)) piece.keyframe = scope.keyframe;
    pieces.push(piece);
  };
  for (const { content, meta } of tags) {
    append(meta.start);
    const span = spanStart.exec(content);
    const anchor = linkStart.exec(content);
    if (span && !scope && link === null) {
      if (span[1].split(' ').some(point => point && !Number.isSafeInteger(Number(point.slice(replayKey.length + 1))))) {
        throw Error('解説Markdownの手数が大きすぎます。');
      }
      scope = { at: readMoveReferences(span[1], replayKey), file: span[2], rank: span[3], keyframe: Number(span[4]) };
    }
    else if (content === '</span>' && scope && link === null) scope = null;
    else if (anchor && link === null) link = Number(anchor[1]);
    else if (content === '</a>' && link !== null) link = null;
    else throw Error('手数の囲み、またはリンクの書式を確認してください。');
    start = meta.end;
  }
  if (scope || link !== null) throw Error('手数の囲み、またはリンクの終了タグがありません。');
  append(text.length);
  if (pieces.some(piece => !piece.at.every(Number.isSafeInteger) || (piece.jump != null && !Number.isSafeInteger(piece.jump)))) {
    throw Error('解説Markdownの手数が大きすぎます。');
  }
  return pieces.length ? pieces : [emptyPiece()];
}

export function readCommentary(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const tokens = markdown.parse(text, {});
  const lines = text.split('\n');
  let title = '';
  const pieces = [];
  for (const [index, token] of tokens.entries()) {
    if (token.level !== 0 || !token.map) continue;
    if (token.type === 'heading_open' || token.type === 'paragraph_open') {
      const inline = tokens[index + 1].content;
      if (token.tag === 'h1' && !title && !pieces.length) title = inline;
      else {
        const heading = token.type === 'heading_open';
        for (const [offset, piece] of readPieces(inline).entries()) {
          if (heading) pieces.push({ ...piece, kind: 'heading', level: Number(token.tag.slice(1)), continuesHeading: offset > 0 });
          else pieces.push({ ...piece, kind: 'text', paragraphStart: offset === 0 });
        }
      }
    } else {
      const raw = lines.slice(token.map[0], token.map[1]).join('\n');
      pieces.push({ ...emptyPiece(raw), kind: 'markdown' });
    }
  }
  return { title, pieces };
}

export function commentaryHeading(pieces, index) {
  if (pieces[index]?.kind !== 'heading') return [];
  let first = index;
  while (pieces[first].continuesHeading && pieces[first - 1]?.kind === 'heading') first -= 1;
  let last = index + 1;
  while (pieces[last]?.kind === 'heading' && pieces[last].continuesHeading) last += 1;
  return pieces.slice(first, last);
}

export function headingNavigation(heading, max) {
  const steps = [...new Set(heading.flatMap(piece => piece.at))].filter(step => step <= max);
  const marked = heading.find(piece => piece.at.includes(piece.keyframe) && steps.includes(piece.keyframe));
  return { steps, keyframe: marked?.keyframe ?? steps[0] };
}

export function commentaryKeyframes(pieces, max) {
  const keyframes = [];
  for (let index = 0; index < pieces.length;) {
    const heading = commentaryHeading(pieces, index);
    const { keyframe } = headingNavigation(heading, max);
    if (keyframe != null) keyframes.push(keyframe);
    index += heading.length || 1;
  }
  return keyframes;
}

export function commentarySegments(pieces, max) {
  const segments = [];
  let section = [];
  function finishSection() {
    const steps = section.flatMap(piece => [...piece.at, piece.jump])
      .filter(step => Number.isInteger(step) && step >= 0 && step <= max);
    if (steps.length) {
      const label = section.filter(piece => piece.kind === 'heading').map(piece => piece.text).join('').trim();
      segments.push({ start: Math.min(...steps), end: Math.max(...steps), label });
    }
  }
  for (const piece of pieces) {
    if (piece.kind === 'heading' && !piece.continuesHeading) {
      finishSection();
      section = [];
    }
    section.push(piece);
  }
  finishSection();
  return segments.sort((a, b) => a.start - b.start || a.end - b.end);
}

function writePiece(piece) {
  let text = piece.text.replaceAll('<', '&lt;');
  const singleLine = piece.at.length || piece.jump != null || piece.file || piece.rank;
  if (singleLine) text = text.replace(/\r?\n/g, ' ');
  if (piece.jump != null) text = `<a href="#${boardId}" data-replay-ply="${piece.jump}">${text}</a>`;
  if (piece.at.length || piece.file || piece.rank) {
    const file = piece.file ? ` data-replay-file="${piece.file}"` : '';
    const rank = piece.rank ? ` data-replay-rank="${piece.rank}"` : '';
    const keyframe = piece.kind === 'heading' && piece.at.includes(piece.keyframe) ? ` data-replay-keyframe="${piece.keyframe}"` : '';
    text = `<span data-replay-at="${piece.at.map(step => `${replayKey}:${step}`).join(' ')}"${file}${rank}${keyframe}>${text}</span>`;
  }
  return text;
}

function serialize(model, editing = false) {
  const blocks = [];
  for (const [index, piece] of model.pieces.entries()) {
    const open = blocks.at(-1);
    const newBlock = open?.kind !== piece.kind || piece.kind === 'markdown'
      || (piece.kind === 'heading' ? !piece.continuesHeading : piece.paragraphStart);
    if (newBlock) blocks.push({ kind: piece.kind, level: piece.level, entries: [] });
    blocks.at(-1).entries.push({ piece, index });
  }
  const rendered = blocks.map(block => {
    const text = block.entries.map(({ piece, index }, offset) => {
      const source = writePiece(piece);
      if (!editing) return source;
      const separator = block.kind === 'markdown' && source.trim() ? '\n\n' : '';
      // A trailing Markdown escape must not consume the next piece's edit marker.
      const text = offset < block.entries.length - 1 ? source.replace(/(?<!\\)((?:\\\\)*)\\$/, '$1&#92;') : source;
      return `<commentary-point ${index}/>` + separator + text;
    }).join('');
    if (!text.trim()) return '';
    if (block.kind === 'heading') return `${'#'.repeat(block.level || 2)} ${text.replace(/\r?\n/g, ' ')}`;
    return text;
  });
  const title = model.title.trim().replace(/[\r\n]+/g, ' ').replaceAll('<', '&lt;');
  return [title && `# ${title}`, ...rendered].filter(Boolean).join('\n\n') + '\n';
}

export function writeCommentary(model) {
  return serialize(model);
}

export function renderCommentary(model, selectedPiece, editorIds, endId) {
  if (!editorIds) return markdown.render(writeCommentary(model));
  const prose = markdown.render(serialize(model, true), { editModel: model, selectedPiece, editorIds });
  const end = editMark(model.pieces.length, endId, '末尾を選択', !selectedPiece);
  return `${prose}<p class="commentary-end-point">${end}<span>末尾</span></p>`;
}

function commentaryExcerpt(piece) {
  const source = piece.text.trim().replace(/\s+/g, ' ');
  const text = markdown.parseInline(source, {})[0].children
    .filter(token => token.type === 'text' || token.type === 'code_inline')
    .map(token => token.content).join('').trim();
  if (!text) return '空の文章';
  const letters = [...text];
  if (letters.length <= 22) return text;
  return `${letters.slice(0, 22).join('')}…`;
}
