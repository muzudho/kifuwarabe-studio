const copyLabel = 'クリップボードにマークダウン式で盤図をコピーする';

export function replayBoardHelp({ replay = true, copy = true, note } = {}) {
  const help = document.createElement('details');
  help.className = 'replay-board-help';
  const summary = document.createElement('summary');
  summary.textContent = '盤図の使い方';
  const text = document.createElement('p');
  text.textContent = [
    replay && '［◀］［▶］とシークバーで手を進めたり戻したりできます。シークバーの下の長方形は解説の局面範囲です。押すとその範囲の先頭に移動します。［▰←］［→▰］で前後の範囲の先頭へ移動します。',
    copy && 'コピーボタンは表示中の盤図をMarkdown形式でコピーします。',
    note,
  ].filter(Boolean).join('');
  help.append(summary, text);
  return help;
}

export function replayBoardCopy(readDiagram) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'replay-board-copy';
  button.setAttribute('aria-label', copyLabel);
  const icon = document.createElement('span');
  icon.className = 'go-copy-icon';
  icon.setAttribute('aria-hidden', 'true');
  const hint = document.createElement('span');
  hint.className = 'go-copy-hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = copyLabel;
  button.append(icon, hint);
  button.addEventListener('keydown', event => {
    if (event.key === 'Escape') button.classList.add('go-copy--hint-dismissed');
  });
  const showHint = () => button.classList.remove('go-copy--hint-dismissed');
  button.addEventListener('focus', showHint);
  button.addEventListener('pointerenter', showHint);
  const status = document.createElement('span');
  status.className = 'replay-board-copy-status';
  status.setAttribute('role', 'status');
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(`\`\`\`plaintext\n${readDiagram()}\n\`\`\`\n`);
      status.textContent = 'Markdown形式でコピーしました。';
    } catch {
      status.textContent = 'コピーできませんでした。ブラウザーのクリップボード権限を確認してください。';
    } finally {
      button.disabled = false;
    }
  });
  return { button, status };
}
