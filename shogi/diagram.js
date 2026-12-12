export function shogiBoardDiagram({ board, files, ranks, hands, label }) {
  const rows = ranks.map((rank, row) =>
    `${rank} ${board.slice(row * files.length, (row + 1) * files.length).map(code => label(code) || ' ・').join(' ')}`);
  return [`後手の持ち駒 ${hands[1] || 'なし'}`, `   ${files.join('   ')}`, ...rows,
    `先手の持ち駒 ${hands[0] || 'なし'}`].join('\n');
}

export function copyDiagram(record, current) {
  const { files, ranks, frames } = record;
  const frame = frames[current];
  return shogiBoardDiagram({
    board: frame.board, files, ranks,
    hands: ['+', '-'].map(side => record.handOrder.filter(code => frame.hands[side][code])
      .map(code => `${record.pieces[code]}×${frame.hands[side][code]}`).join(' ')),
    label: code => code ? `${code[0] === '+' ? '▲' : '△'}${record.pieces[code.slice(1)]}` : '',
  });
}
