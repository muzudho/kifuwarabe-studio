// Small SVG silhouettes derived from the concept board, kept crisp at mobile sizes.
const shapes = {
  '歩':'<circle cx="20" cy="11" r="8"/><path d="M15 22h10l-1 6 8 7H8l8-7ZM4 38h32v5H4Z"/>',
  '香':'<path d="M20 2 8 21l9 5v17h6V26l9-5Z"/><path d="M20 8v14" class="icon-cutout-stroke" stroke="#f4ce86" stroke-width="2"/>',
  '桂':'<path d="m14 2 5 6 10-2 8 13-6 16H10l9-12-9 4-8-8L13 9Z M7 38h29v5H7Z"/><circle cx="24" cy="14" r="2" class="icon-cutout-fill" fill="#f4ce86"/><path d="m30 12 3 9-4 9" fill="none" class="icon-cutout-stroke" stroke="#f4ce86" stroke-width="2"/>',
  '銀':'<path d="m20 4 11 9v15l-11 7-11-7V13zM5 39v-5l8-4 7 8 7-8 8 4v5z"/><path d="m12 17 8 4 8-4v5l-6 3v7h-4v-7l-6-3z" class="icon-cutout-fill" fill="#f4ce86"/>',
  // One ink color. The crest, badge and armor details reveal the wood underneath.
  '金':`<path class="gold-helmet-shell" fill-rule="evenodd" d="
    M3 3Q10 .5 16 6Q13 8 14 12L15.5 13A4.5 4.5 0 1 1 24.5 13L26 12Q27 8 24 6Q30 .5 37 3Q32 6 31 11L30.7 12.2C34 16 36.5 21.5 39 27Q35 29 32 30L33.5 33.5 29 34 26 27Q25.5 32 29 36Q20 41 11 36Q14.5 32 14 27L11 34 6.5 33.5 8 30Q5 29 1 27C3.5 21.5 6 16 9.3 12.2L9 11Q8 6 3 3Z
    M6 4.1Q10.4 3.1 13.5 6.3Q11 9 12.7 13.5Q15 17.5 20 17.5Q25 17.5 27.3 13.5Q29 9 26.5 6.3Q29.6 3.1 34 4.1Q30.7 6.6 29.7 11.5Q27.3 21 20 21Q12.7 21 10.3 11.5Q9.3 6.6 6 4.1Z
    M23 12.6a3 3 0 1 0-6 0 3 3 0 1 0 6 0Z
    M11.6 22Q20 25 28.4 22L29.3 24.6Q20 27.7 10.7 24.6Z
    M6.3 21.3Q8 22.7 10 23.9L8.2 28.1Q5.3 27.2 3.7 26Z
    M33.7 21.3Q32 22.7 30 23.9L31.8 28.1Q34.7 27.2 36.3 26Z
    M13.8 33.6Q20 35.8 26.2 33.6L27.2 35.4Q20 38 12.8 35.4Z"/>`,
  '玉':'<path d="M18 1h4v5h5v4h-5v5h-4v-5h-5V6h5Z"/><path d="M20 17C10 7-1 18 6 27L11 33H29L34 27C41 18 30 7 20 17Z"/><path d="M18 20C10 12 6 19 10 25L14 30h4ZM22 20C30 12 34 19 30 25L26 30h-4Z" class="icon-cutout-fill" fill="#f4ce86"/><path d="M9 35h22v4H9ZM7 41h26v3H7Z"/>',
  '角':'<path d="M20 3c-18 15-11 22-5 24l-4 6h18l-4-6C38 20 25 8 20 3M9 35h22v4H9z"/><path d="m24 10-9 12" fill="none" class="icon-cutout-stroke" stroke="#f4ce86" stroke-width="3"/>',
  '飛':'<path d="M3 3h8v7h5V3h8v7h5V3h8v14l-6 5H9l-6-5ZM10 25h20v12H10ZM7 40h26v4H7Z"/>'
};
// Directions are relative to the piece, so rotating the whole piece also rotates its guide.
const gold = ['NW','N','NE','E','S','W'];
export const moves = {
  '歩':{dots:['N']},'香':{bars:['N']},'桂':{jumps:['NW','NE']},
  '銀':{dots:['NW','N','NE','SE','SW']},'金':{dots:gold},
  'と':{dots:gold},'杏':{dots:gold},'圭':{dots:gold},'全':{dots:gold},
  '玉':{dots:['N','NE','E','SE','S','SW','W','NW']},
  '飛':{bars:['N','E','S','W']},'角':{bars:['NW','NE','SE','SW']},
  '竜':{bars:['N','E','S','W'],dots:['NW','NE','SE','SW']},
  '馬':{bars:['NW','NE','SE','SW'],dots:['N','E','S','W']}
};
const positions = {N:[30,7],NE:[47,16],E:[53,36],SE:[49,57],S:[30,64],SW:[11,57],W:[7,36],NW:[13,16]};
export function pieceIcon(label) {
  const origin = {'と':'歩','杏':'香','圭':'桂','全':'銀'};
  label = label === '王' ? '玉' : label;
  if (!moves[label]) return null;
  const guide = moves[label];
  const marks = [];
  for (const dir of guide.dots || []) {
    const [x,y] = positions[dir]; marks.push(`<circle class="move-dot" cx="${x}" cy="${y}" r="2.6"/>`);
  }
  for (const dir of [...(guide.bars || []),...(guide.jumps || [])]) {
    const [x,y] = positions[dir];
    // Knight jumps: two ranks forward, one file sideways (26.6 degrees from vertical).
    const horizontal = guide.jumps ? 2 : 3;
    const dx = dir.includes('E') ? horizontal : dir.includes('W') ? -horizontal : 0;
    const dy = dir.includes('N') ? -4 : dir.includes('S') ? 4 : 0;
    marks.push(`<path class="${guide.jumps ? 'move-jump' : 'move-bar'}" d="M${x-dx} ${y-dy}L${x+dx} ${y+dy}"/>`);
  }
  const base = label === '馬' ? '角' : label === '竜' ? '飛' : label;
  const main = origin[label] ? '金' : base;
  const color = /^[と杏圭全馬竜]$/.test(label) ? '#b93622' : '#172c39';
  const badge = origin[label] ? `<g class="origin-icon" fill="#172c39" transform="translate(39 46) scale(.34)">${shapes[origin[label]]}</g>` : '';
  const transform = origin[label] ? 'translate(11 19) scale(.88)'
    : /^[歩香桂]$/.test(label) ? 'translate(8.4 14) scale(1.08)'
    : /^[角馬]$/.test(label) ? 'translate(7.6 12) scale(1.12)'
    : label === '金' ? 'translate(10 19)'
    : /^[玉銀]$/.test(label) ? 'translate(9.2 12) scale(1.04)'
    : 'translate(12 14) scale(.9)';
  return `<svg viewBox="0 0 60 72" aria-hidden="true" focusable="false"><g class="movement-guide" fill="#087768" stroke="#087768">${marks.join('')}</g><g class="main-icon" fill="${color}" transform="${transform}">${shapes[main]}</g>${badge}</svg>`;
}
