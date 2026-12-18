import { mountCommentaryBoard } from './commentary-board.js';
import { connectPiecePreview } from './commentary-piece-preview.js';
import { commentaryHeading, emptyPiece, headingNavigation, readCommentary, renderCommentary, replayKey, writeCommentary } from './commentary-markdown.js';
import { decodeGameRecord, loadSharedCommentary, maxInput } from './commentary-shared-files.js';
import { linkedPositionNotes, positionNotes } from './position-notes.js';
import { seekReplay } from './replay-navigation.js';
import { boardDiagram, mountReplayControls, replayMoveLabel, replayStart, showReplayFrame, viewerKeyframes } from './commentary-player.js';
import { replayBoardCopy, replayBoardHelp } from './replay-board-tools.js';

export async function mountStudio({ format, parseRecord, emptyRecord, pieceStyle, example, sample: initialSample }) {
  const app = document.querySelector('[data-commentary-app]');
  const game = app.dataset.commentaryApp;
  const pageUrl = new URL(location.href);
  let editorMode = pageUrl.searchParams.get('mode') === 'editor';
  const isShogi = game === 'shogi';
  const isRenju = game === 'renju';
  const isChess = game === 'chess';
  const desktop = matchMedia('(min-width: 1050px)');
  const exampleRecord = './example.' + format.toLowerCase();
  const exampleNotes = './example.md';
  const exampleParams = new URLSearchParams(example ?? { kifu: exampleRecord, commentary: exampleNotes, teme: '1' });

  app.innerHTML = `
  <section class="commentary-board-panel" aria-labelledby="board-title">
    <div class="commentary-panel-head" id="commentary-board-header">
      <h2 id="board-title">盤図</h2>
    </div>
    <figure id="replay-board" data-replay-key="game" data-replay-format="1">
      <div id="board-position"></div><div class="replay-board-toolbar" id="board-navigation"></div>
      <figcaption id="move-label"></figcaption>
    </figure>
  </section>
  <div class="commentary-tabs" id="commentary-tabs" role="group" aria-label="表示するパネル">
    <button type="button" id="show-preview" aria-controls="preview-panel" aria-pressed="true">解説</button>
    <button type="button" id="show-editor" aria-controls="editor-panel" aria-pressed="false">編集</button>
  </div>
  <section class="commentary-panel commentary-preview-panel" id="preview-panel" aria-labelledby="preview-title">
    <div class="commentary-panel-head"><h2 id="preview-title">解説</h2>
      <span id="commentary-edit-hint" class="commentary-edit-hint" hidden>鉛筆番号で文章を選択</span>
      <a id="open-commentary-editor" class="commentary-view-link commentary-view-link--edit" href="?mode=editor" hidden>編集する</a>
    </div>
    <div id="commentary-preview" tabindex="0" aria-label="解説"></div>
  </section>
  <section class="commentary-panel commentary-editor-panel" id="editor-panel" aria-labelledby="editor-title">
    <div class="commentary-panel-head"><h2 id="editor-title">解説を書く</h2>
      <a id="open-commentary-reader" class="commentary-view-link commentary-view-link--read" href="./" hidden>記事表示</a>
    </div>
    <div class="commentary-editor-body">
      <section class="commentary-editor-group" aria-labelledby="commentary-files-title">
        <h3 class="commentary-editor-group-title" id="commentary-files-title">棋譜と解説のファイル</h3>
        <details class="commentary-publishing-help">
          <summary>公開の仕方</summary>
          <ol>
            <li>棋譜（${format}）と、［Markdownを保存］で保存した解説を、公開できる場所に置きます。</li>
            <li>このページのURLに <code>kifu</code> と <code>commentary</code> を付け、２つのファイルのURLを渡して共有します。</li>
          </ol>
          <p>同じサイトにファイルを置いた場合の例</p>
          <p><code>?kifu=${exampleRecord}&amp;commentary=./example.md&amp;teme=1</code></p>
          <p><code>&amp;teme=4</code> を付けると４手目から開きます。<code>teme=0</code> は開始局面です。棋譜にない手数を指定した場合は、通常の初期局面を表示します。SGF の研究ステップでは <code>teme=0</code> がステップ1です。</p>
          ${isShogi ? '<p>駒表示は <code>&amp;piece=shogi</code> で漢字、<code>&amp;piece=chess</code> でアイコンを指定できます。</p>' : ''}
          <p><a href="?${exampleParams.toString().replaceAll('&', '&amp;')}" target="_blank" rel="noopener">動く共有URLを見てみる</a></p>
          <p>閲覧用のURLに <code>&amp;mode=editor</code> を足すと、同じファイルを編集画面で開けます。ファイルのURLに <code>&amp;</code> や <code>#</code> がある場合は、値をURLエンコードしてください。</p>
          <p>別サイトのファイルには、ブラウザーからの読み込み許可（CORS）が必要です。</p>
        </details>
        <details>
          <summary>棋譜を入れ替える（${format}）</summary>
          ${isRenju ? '<p>連珠のSGF（GM[4]、15路）を読み込めます。</p>' : isChess ? '<p>標準チェスのPGNを１局読み込み、主変化を再生します。白と黒の着手をそれぞれ１手として数えます。</p>' : ''}
          <label class="commentary-field">棋譜テキスト<textarea id="record-input" rows="7" maxlength="${maxInput}" spellcheck="false"></textarea></label>
          <label class="commentary-field">ファイルから開く<input id="record-file" type="file" accept=".${format.toLowerCase()},.txt,text/plain"></label>
          <div class="commentary-actions">
            <button type="button" id="load-record">この棋譜を読み込む</button>
            <button type="button" id="sample-record">サンプル棋譜</button>
          </div>
          <p id="record-status" class="commentary-message" role="status"></p>
        </details>
        <details>
          <summary>解説Markdownの読み込み・書き出し</summary>
          <label class="commentary-field">解説Markdown<textarea id="markdown-input" rows="7" maxlength="${maxInput}" spellcheck="false"></textarea></label>
          <div class="commentary-actions">
            <button type="button" id="load-markdown">この解説を読み込む</button>
            <button type="button" id="copy-markdown">現在の解説をコピー</button>
            <button type="button" id="download-markdown">Markdownを保存</button>
          </div>
          <p id="markdown-status" class="commentary-message" role="status"></p>
        </details>
      </section>
      <section class="commentary-editor-group commentary-editor-group--title" aria-labelledby="article-title-label">
        <label class="commentary-field">
          <span class="commentary-editor-group-title" id="article-title-label">記事タイトル</span>
          <input id="article-title" type="text" maxlength="200">
        </label>
      </section>
      <section class="commentary-editor-group commentary-editor-group--add" aria-labelledby="edit-structure-title">
        <h3 class="commentary-editor-group-title" id="edit-structure-title">挿入・削除</h3>
        <div class="commentary-actions">
          <button type="button" id="insert-passage" class="commentary-primary">挿入</button>
          <button type="button" id="remove-passage">削除</button>
        </div>
      </section>
      <fieldset id="passage-fields">
        <legend id="passage-legend">編集</legend>
        <div class="commentary-heading-options">
          <label class="commentary-heading-toggle"><input id="passage-heading" type="checkbox">見出しにする</label>
          <label class="commentary-heading-toggle" id="mark-heading-option" hidden><input id="mark-heading-step" type="checkbox" disabled><span id="mark-heading-label">こっちを◆に変える</span></label>
        </div>
        <section class="commentary-board-operation" id="board-operation" aria-labelledby="board-operation-title">
          <h3 id="board-operation-title">盤図操作 <span class="commentary-board-hint">（盤クリックでも可）</span></h3>
          <div class="commentary-coordinate-row">
            <label class="commentary-field"><input id="passage-steps" type="text" inputmode="numeric" aria-label="手目"><span id="passage-step-label">手目</span></label>
            <label class="commentary-field"><input id="passage-file" type="text" maxlength="8"><span>筋</span></label>
            <label class="commentary-field"><input id="passage-rank" type="text" maxlength="8"><span>段</span></label>
          </div>
          <div class="commentary-actions commentary-board-actions">
            <select id="reuse-board" aria-label="ほかの盤図指定を選ぶ"></select>
            <button type="button" id="clear-board">クリアー</button>
          </div>
        </section>
        <div class="commentary-field commentary-passage-text">
          <textarea id="passage-text" aria-label="文章" rows="4" maxlength="20000"></textarea>
          <div class="commentary-passage-preview" id="passage-preview-overlay" aria-hidden="true" hidden>
            <span></span>
            <textarea readonly tabindex="-1"></textarea>
          </div>
        </div>
        <button type="button" id="insert-link" disabled>本文の前に手数リンクを挿入</button>
      </fieldset>
      <p id="field-status" class="commentary-warning" role="status"></p>
    </div>
  </section>`;

  const get = id => document.getElementById(id);
  const preview = get('commentary-preview');
  const editor = get('editor-panel');
  const textField = get('passage-text');
  const refreshPiecePreview = connectPiecePreview(preview, get('passage-preview-overlay'), index => model.pieces[index]);
  const fields = get('passage-fields');
  const recordInput = get('record-input');
  const markdownInput = get('markdown-input');
  const shareStatus = get('commentary-share-status');
  const sample = initialSample ?? await loadSharedCommentary(new URL('?' + exampleParams, pageUrl)).catch(error => {
    shareStatus.hidden = false;
    shareStatus.textContent = error.message;
    return { record: emptyRecord, notes: '# 棋譜の解説' };
  });
  let record = parseRecord(sample.record);
  let model = readCommentary(sample.notes);
  let editorIds = new WeakMap();
  let nextEditorId = 1;
  let endEditorId;
  let current = 0;
  let pieceIndex = 0;
  let board;
  let pickedPoint;
  let icons = pieceStyle?.initialIcons(pageUrl) ?? false;
  let slider;
  let notes = [];
  let activateNotes = () => {};
  let keyframeSignature;
  let panel = 'editor';

  function updatePanels() {
    get('commentary-tabs').hidden = !editorMode;
    get('preview-panel').hidden = editorMode && !desktop.matches && panel !== 'preview';
    editor.hidden = !editorMode || (!desktop.matches && panel !== 'editor');
    for (const name of ['preview', 'editor']) get(`show-${name}`).setAttribute('aria-pressed', String(panel === name));
  }
  for (const name of ['preview', 'editor']) get(`show-${name}`).addEventListener('click', () => {
    panel = name;
    updatePanels();
    if (name === 'preview') paint();
  });
  desktop.addEventListener('change', updatePanels);

  function selected() {
    return model.pieces[pieceIndex];
  }

  function linkPly() {
    return selected()?.at[0] ?? current;
  }

  function displayStep(step) {
    return step + (record.study ? 1 : 0);
  }

  function stepLinkText(step) {
    return record.study ? `ステップ${displayStep(step)}` : `${step}手目`;
  }

  function moveTo(step, motion) {
    if (current !== step) boardCopy.status.textContent = '';
    current = step;
    paint(true, undefined, motion);
  }

  function moveLabel(step) {
    return replayMoveLabel(record.frames[step], icons ? pieceStyle.notation(record.frames[step].label) : undefined);
  }

  function paint(reveal = false, link, motion) {
    activateNotes(current);
    const matches = notes.filter(note => note.steps.includes(current));
    showReplayFrame(board, notes, current, link, motion);
    const label = moveLabel(current);
    get('move-label').textContent = label;
    slider?.setAttribute('aria-valuetext', label);
    if (editorMode) {
      const button = get('insert-link');
      const piece = selected();
      const invalid = get('passage-steps').getAttribute('aria-invalid') === 'true';
      const target = piece?.kind === 'heading' ? '見出しのこの部分' : '本文';
      button.textContent = `${target}の前に ${stepLinkText(linkPly())}リンクを挿入`;
      button.disabled = !piece || piece.kind === 'markdown' || invalid;
      const marker = get('mark-heading-step');
      const heading = commentaryHeading(model.pieces, pieceIndex);
      const { steps, keyframe } = headingNavigation(heading, record.frames.length - 1);
      const candidate = piece?.at[0];
      const available = steps.length > 1 && steps.includes(candidate);
      get('mark-heading-option').hidden = !available;
      marker.checked = available && candidate === keyframe;
      marker.disabled = !available || invalid || marker.checked;
      get('mark-heading-label').textContent = marker.checked ? '◆に設定済み' : 'こっちを◆に変える';
    }
    if (!reveal || !desktop.matches) return;
    const area = preview.getBoundingClientRect();
    const visible = node => {
      const bounds = node.getBoundingClientRect();
      return bounds.top >= area.top + 8 && bounds.bottom <= area.bottom - 8;
    };
    const prose = matches.filter(note => !note.heading);
    const target = link ?? prose.find(note => visible(note.node))?.node ?? prose[0]?.node ?? matches[0]?.node;
    if (target && !visible(target)) preview.scrollTop += target.getBoundingClientRect().top - area.top - 14;
  }

  const boardCopy = replayBoardCopy(() => pieceStyle ? pieceStyle.copyDiagram(record, current) : boardDiagram(record, current));
  get('replay-board').after(replayBoardHelp({ note: isShogi
    ? 'コピーした盤図では▲が先手、△が後手です。'
    : isChess ? 'コピーした盤図には、駒の配置と手番を表すFENも含まれます。'
    : 'コピーした盤図では x・o が黒石・白石、X・O が直前の着手、. が空点です。' }));

  function rebuildNavigation(keyframes) {
    ({ slider } = mountReplayControls(get('board-navigation'), { current, max: record.frames.length - 1,
      marks: keyframes, labelFor: moveLabel, copy: boardCopy, onMove: moveTo }));
  }

  function renderPreview(reset = false, revealSelection = false, initialStep) {
    const scroll = preview.scrollTop;
    const piece = selected();
    preview.innerHTML = editorMode ? renderCommentary(model, piece, editorIds, endEditorId) : renderCommentary(model);
    if (icons) for (const notation of pieceStyle.prepareNotation(preview)) notation.node.textContent = notation.icons;
    refreshPiecePreview();
    if (!reset) preview.scrollTop = scroll;
    notes = linkedPositionNotes(preview, replayKey);
    activateNotes = positionNotes(notes);
    const keyframes = viewerKeyframes(model, record.frames.length - 1);
    const signature = JSON.stringify([record.frames.length, keyframes, icons]);
    if (reset) {
      current = initialStep ?? keyframes[0] ?? 0;
      boardCopy.status.textContent = '';
    }
    if (reset || keyframeSignature !== signature) {
      keyframeSignature = signature;
      rebuildNavigation(keyframes);
    }
    const invalid = new Set();
    for (const note of notes) for (const step of note.steps) if (step >= record.frames.length) invalid.add(step);
    for (const link of preview.querySelectorAll('a[data-replay-ply]')) if (Number(link.dataset.replayPly) >= record.frames.length) {
      invalid.add(Number(link.dataset.replayPly));
      link.setAttribute('aria-disabled', 'true');
    }
    const badLocations = [...preview.querySelectorAll('[data-replay-file], [data-replay-rank]')]
      .some(node => !board.resolve(node.dataset.replayFile, node.dataset.replayRank));
    get('field-status').textContent = [
      invalid.size && `棋譜の範囲外の${record.study ? 'ステップ' : '手数'}があります（${[...invalid].map(displayStep).join('、')}）。`,
      badLocations && '盤にない筋または段を指定した解説があります。',
    ].filter(Boolean).join(' ');
    paint(reset);
    if (revealSelection && desktop.matches) {
      const mark = preview.querySelector('.commentary-edit-mark[aria-current="true"]')?.getBoundingClientRect();
      const area = preview.getBoundingClientRect();
      if (mark && (mark.top < area.top + 8 || mark.bottom > area.bottom - 8)) {
        preview.scrollTop += mark.top - area.top - area.height / 3;
      }
    }
  }

  preview.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const point = event.target.closest('button[data-edit-piece]');
    if (point) {
      pieceIndex = Number(point.dataset.editPiece);
      panel = 'editor';
      updatePanels();
      refresh(true);
      const target = selected() ? textField : get('insert-passage');
      target.scrollIntoView({ block: 'nearest' });
      return;
    }
    const link = event.target.closest('a[data-replay-ply][href="#replay-board"]');
    if (!link) return;
    event.preventDefault();
    if (link.hasAttribute('aria-disabled')) return;
    seekReplay(slider, Number(link.dataset.replayPly));
    paint(true, link);
    if (!desktop.matches) {
      slider.focus({ preventScroll: true });
      get('replay-board').scrollIntoView({ block: 'start' });
    }
  });

  function updateForm(focus = false) {
    const stepLabel = record.study ? 'ステップ' : '手目';
    get('passage-step-label').textContent = stepLabel;
    get('passage-steps').setAttribute('aria-label', stepLabel);
    const piece = selected();
    const id = piece ? editorIds.get(piece) : endEditorId;
    get('insert-passage').textContent = `✏︎ #${id} の前に挿入`;
    get('remove-passage').textContent = `✏︎ #${id} 削除`;
    get('remove-passage').disabled = !piece;
    fields.hidden = !piece;
    if (!piece) {
      selectBoardPoint();
      if (focus) get('insert-passage').focus({ preventScroll: true });
      return;
    }
    const heading = piece.kind === 'heading';
    const annotated = piece.kind !== 'markdown';
    get('passage-legend').textContent = `#${id} 編集`;
    get('passage-heading').checked = heading;
    get('passage-heading').disabled = !annotated;
    textField.value = piece.text;
    get('passage-steps').value = piece.at.map(displayStep).join(', ');
    get('passage-steps').removeAttribute('aria-invalid');
    get('passage-file').value = piece.file ?? '';
    get('passage-rank').value = piece.rank ?? '';
    selectBoardPoint(piece.file, piece.rank);
    get('board-operation').hidden = !annotated;
    updateBoardChoices(piece);
    if (focus) textField.focus({ preventScroll: true });
  }

  function refresh(focus = false, reset = false, initialStep) {
    if (editorMode) {
      for (const piece of model.pieces) {
        if (!editorIds.has(piece)) editorIds.set(piece, nextEditorId++);
      }
      endEditorId ??= nextEditorId++;
      updateForm(focus);
    }
    renderPreview(reset, focus, initialStep);
  }

  get('insert-passage').addEventListener('click', () => {
    const after = selected();
    const piece = emptyPiece();
    if (after?.kind === 'text' && after.paragraphStart) {
      piece.paragraphStart = true;
      after.paragraphStart = false;
    }
    model.pieces.splice(pieceIndex, 0, piece);
    refresh(true);
  });
  get('passage-heading').addEventListener('change', event => {
    const piece = selected();
    if (event.target.checked && piece.at.length > 1) {
      event.target.checked = false;
      get('field-status').textContent = '見出しの各部分に指定できる手数は１つです。';
      return;
    }
    piece.kind = event.target.checked ? 'heading' : 'text';
    const previous = model.pieces[pieceIndex - 1];
    const next = model.pieces[pieceIndex + 1];
    if (event.target.checked) {
      piece.continuesHeading = previous?.kind === 'heading';
      piece.level = (piece.continuesHeading ? previous.level : next?.level) || 2;
      if (next?.kind === 'heading') next.continuesHeading = true;
    } else {
      delete piece.keyframe;
      piece.continuesHeading = false;
      piece.paragraphStart = false;
      if (next?.kind === 'text') next.paragraphStart = false;
      if (next?.kind === 'heading') next.continuesHeading = false;
    }
    refresh();
  });
  get('article-title').addEventListener('input', event => {
    model.title = event.target.value;
    renderPreview();
  });

  function editPiece(updateSteps = false) {
    const piece = selected();
    piece.text = textField.value;
    const stepsField = get('passage-steps');
    const parts = stepsField.value.trim().split(/[\s,、]+/).filter(Boolean);
    const firstStep = record.study ? 1 : 0;
    const validSteps = parts.every(step => /^\d+$/.test(step) && Number.isSafeInteger(Number(step)) && Number(step) >= firstStep)
      && (piece.kind !== 'heading' || parts.length <= 1);
    stepsField.setAttribute('aria-invalid', String(!validSteps));
    if (validSteps && updateSteps) {
      piece.at = [...new Set(parts.map(step => Number(step) - firstStep))];
      if (!piece.at.includes(piece.keyframe)) delete piece.keyframe;
      // Keep the link while the editor briefly empties the field to replace its value.
      piece.linked ??= piece.jump != null;
      if (piece.linked) {
        piece.jump = piece.at[0];
        if (piece.jump != null && /^(?:[\d０-９]+手目|ステップ[\d０-９]+)$/u.test(piece.text)) {
          textField.value = piece.text = stepLinkText(piece.jump);
        }
      }
    }
    for (const axis of ['file', 'rank']) {
      const input = get(`passage-${axis}`);
      const value = input.value.trim();
      const valid = !value || /^[\p{L}\p{N}]{1,8}$/u.test(value);
      input.setAttribute('aria-invalid', String(!valid));
      if (valid) piece[axis] = value || undefined;
    }
    renderPreview(false, true);
    if (!validSteps) get('field-status').textContent = record.study ? 'ステップは１以上の整数で指定してください。見出しの各部分に指定できるステップは１つです。' : '手数は０以上の整数で指定してください。見出しの各部分に指定できる手数は１つです。';
  }
  textField.addEventListener('input', () => editPiece());
  get('passage-steps').addEventListener('input', () => editPiece(true));
  function selectBoardPoint(file, rank) {
    const point = board.resolve(file?.trim(), rank?.trim())?.point;
    pickedPoint = point >= 0 ? point : undefined;
    board.selectPoint(pickedPoint);
  }
  for (const id of ['passage-file', 'passage-rank']) get(id).addEventListener('input', () => {
    selectBoardPoint(get('passage-file').value, get('passage-rank').value);
    editPiece();
  });
  function updateBoardChoices(currentPiece) {
    const select = get('reuse-board');
    const used = new Set();
    const choices = [];
    for (const [index, piece] of model.pieces.entries()) {
      const { at, file, rank } = piece;
      if (piece === currentPiece || (!at.length && !file && !rank)) continue;
      if (currentPiece.kind === 'heading' && at.length > 1) continue;
      const key = JSON.stringify([at, file ?? '', rank ?? '']);
      if (used.has(key)) continue;
      used.add(key);
      const stepLabel = at.length ? at.map(stepLinkText).join('、') : '—';
      const label = `#${editorIds.get(piece)}  ${stepLabel}・${file ?? '—'}筋・${rank ?? '—'}段`;
      choices.push(new Option(label, String(index)));
    }
    const prompt = new Option(choices.length ? 'ほかの盤図指定を選ぶ' : 'ほかの盤図指定はまだありません', '');
    prompt.disabled = true;
    select.replaceChildren(prompt, ...choices);
    select.value = '';
    select.disabled = !choices.length;
  }

  function applyBoardOperation({ at = [], file, rank }) {
    get('passage-steps').value = at.map(displayStep).join(', ');
    get('passage-file').value = file ?? '';
    get('passage-rank').value = rank ?? '';
    selectBoardPoint(file, rank);
    editPiece(true);
  }

  get('reuse-board').addEventListener('change', event => {
    if (event.target.value === '') return;
    const piece = model.pieces[Number(event.target.value)];
    if (piece) applyBoardOperation(piece);
    event.target.value = '';
  });
  get('clear-board').addEventListener('click', () => applyBoardOperation({}));
  get('mark-heading-step').addEventListener('change', () => {
    const piece = selected();
    for (const part of commentaryHeading(model.pieces, pieceIndex)) delete part.keyframe;
    piece.keyframe = piece.at[0];
    renderPreview(false, true);
  });
  get('insert-link').addEventListener('click', () => {
    const original = selected();
    const jump = linkPly();
    if (!original.at.length) original.at = [jump];
    const link = { ...original, text: stepLinkText(jump), jump, linked: true };
    delete link.keyframe;
    original.paragraphStart = false;
    if (original.kind === 'heading') original.continuesHeading = true;
    model.pieces.splice(pieceIndex, 0, link);
    pieceIndex += 1;
    refresh(true);
  });
  get('remove-passage').addEventListener('click', () => {
    const piece = selected();
    if (!piece) return;
    model.pieces.splice(pieceIndex, 1);
    const next = selected();
    if (piece.kind === 'text' && piece.paragraphStart && next?.kind === 'text') {
      next.paragraphStart = true;
    }
    if (piece.kind === 'heading' && !piece.continuesHeading && next?.kind === 'heading' && next.continuesHeading) {
      next.continuesHeading = false;
    }
    refresh(true);
  });

  function mountBoard() {
    board = mountCommentaryBoard(get('board-position'), record, {
      icons,
      pieceStyle,
      onPick: editorMode ? point => {
        const piece = selected();
        if (piece && piece.kind !== 'markdown') {
          applyBoardOperation({ at: [current], ...board.coordinates(point) });
        } else {
          pickedPoint = point;
          board.selectPoint(point);
        }
      } : undefined,
    });
    board.selectPoint(editorMode ? pickedPoint : undefined);
  }
  if (pieceStyle) {
    const controls = pieceStyle.createSwitch(icons ? 'icons' : 'kanji', mode => {
      icons = mode === 'icons';
      mountBoard();
      renderPreview();
    });
    get('commentary-board-header').append(controls);
  }
  function loadRecord() {
    try {
      if (recordInput.value.length > maxInput) throw Error('棋譜テキストは100万文字までです。');
      record = parseRecord(recordInput.value);
      pickedPoint = undefined;
      mountBoard();
      refresh(false, true);
      get('record-status').textContent = record.study ? `${record.frames.length}件の研究ステップを読み込んだ。` : `${record.frames.length - 1}手の棋譜を読み込んだ。`;
    } catch (error) {
      get('record-status').textContent = error.message;
    }
  }
  get('load-record').addEventListener('click', loadRecord);
  get('sample-record').addEventListener('click', () => {
    recordInput.value = sample.record;
    loadRecord();
  });
  let fileRead = 0;
  get('record-file').addEventListener('change', async event => {
    const request = ++fileRead;
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > maxInput) throw Error('棋譜ファイルは1 MBまでです。');
      const bytes = await file.arrayBuffer();
      if (request !== fileRead) return;
      recordInput.value = decodeGameRecord(bytes);
      loadRecord();
    } catch (error) {
      if (request === fileRead) get('record-status').textContent = error.message;
    }
  });

  function setCommentary(nextModel) {
    model = nextModel;
    editorIds = new WeakMap();
    nextEditorId = 1;
    endEditorId = undefined;
    pieceIndex = 0;
    get('article-title').value = model.title;
  }

  get('load-markdown').addEventListener('click', () => {
    try {
      if (markdownInput.value.length > maxInput) throw Error('解説Markdownは100万文字までです。');
      setCommentary(readCommentary(markdownInput.value));
      refresh(false, true);
      get('markdown-status').textContent = '解説を読み込んだ。';
    } catch (error) {
      get('markdown-status').textContent = error.message;
    }
  });
  get('copy-markdown').addEventListener('click', async () => {
    markdownInput.value = writeCommentary(model);
    try {
      await navigator.clipboard.writeText(markdownInput.value);
      get('markdown-status').textContent = '現在の解説Markdownをコピーした。';
    } catch {
      markdownInput.focus();
      markdownInput.select();
      get('markdown-status').textContent = '選択した解説Markdownをコピーしてください。';
    }
  });
  get('download-markdown').addEventListener('click', () => {
    const objectUrl = URL.createObjectURL(new Blob([writeCommentary(model)], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `${game}-commentary.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  });

  const editLink = get('open-commentary-editor');
  const readerLink = get('open-commentary-reader');

  function updateView() {
    app.dataset.viewMode = editorMode ? 'editor' : 'reader';
    get('commentary-editor-intro').hidden = !editorMode;
    get('commentary-edit-hint').hidden = !editorMode;
    get('preview-title').textContent = editorMode ? '解説プレビュー' : '解説';

    const url = new URL(location.href);
    url.searchParams.delete('mode');
    readerLink.href = url.href;
    url.searchParams.set('mode', 'editor');
    editLink.href = url.href;
    readerLink.hidden = !editorMode;
    editLink.hidden = editorMode;
    updatePanels();
  }

  function syncView() {
    const nextMode = new URL(location.href).searchParams.get('mode') === 'editor';
    if (nextMode === editorMode) return;
    editorMode = nextMode;
    updateView();
    if (board) {
      mountBoard();
      refresh();
    }
  }

  for (const link of [editLink, readerLink]) {
    link.addEventListener('click', event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (link === editLink) panel = 'editor';
      history.pushState(null, '', link.href);
      syncView();
      (editorMode ? readerLink : editLink).focus({ preventScroll: true });
    });
  }
  window.addEventListener('popstate', syncView);

  async function initContent() {
    recordInput.value = sample.record;
    markdownInput.value = sample.notes;
    if (pageUrl.searchParams.has('kifu') || pageUrl.searchParams.has('commentary')) {
      shareStatus.hidden = false;
      shareStatus.textContent = '指定された棋譜と解説を読み込み中です。';
      try {
        const shared = await loadSharedCommentary(pageUrl);
        const sharedRecord = parseRecord(shared.record);
        const sharedNotes = readCommentary(shared.notes);
        record = sharedRecord;
        setCommentary(sharedNotes);
        recordInput.value = shared.record;
        markdownInput.value = shared.notes;
        shareStatus.hidden = true;
      } catch (error) {
        shareStatus.textContent = `${error.message} サンプルを表示しています。`;
      }
    }
    get('article-title').value = model.title;
    app.hidden = false;
    mountBoard();
    refresh(false, true, shareStatus.hidden ? replayStart(pageUrl, record.frames.length - 1) : undefined);
  }

  updateView();
  void initContent();
}
