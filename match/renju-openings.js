export const openingRules = {
  free: '自由打ち（初手天元）',
  taraguchi10: 'タラグチ10（五珠交替打ち）',
  preset: '珠型指定練習',
};

// Basic 26 patterns, in their conventional orientation, from the Japan Renju Association.
const direct = [[0,-2],[1,-2],[2,-2],[1,-1],[2,-1],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]];
const indirect = [[2,-2],[2,-1],[2,0],[2,1],[2,2],[1,0],[1,1],[1,2],[0,1],[0,2],[-1,1],[-1,2],[-2,2]];
const names = [
  ['寒星','渓月','疎星','花月','残月','雨月','金星','松月','丘月','新月','瑞星','山月','遊星'],
  ['長星','峡月','恒星','水月','流星','雲月','浦月','嵐月','銀月','明星','斜月','名月','彗星'],
];

export const patterns = Object.fromEntries([direct, indirect].flatMap((group, g) =>
  group.map((third, index) => [
    (g ? 'I' : 'D') + (index + 1),
    {name:names[g][index], points:[[0,0],[g,-1],third]},
  ])));

export function patternLabel(id) {
  return patterns[id] ? `${patterns[id].name}（${id}）` : '';
}

export function patternOptions() {
  return [0,1].map(group => `<fieldset class="practice-pattern-family"><legend>${group ? '間接打ち' : '直接打ち'}</legend><div class="practice-pattern-grid">${Object.entries(patterns).slice(group*13, group*13+13).map(([id, pattern]) => {
    const stones = pattern.points.map(([x,y],i) => `<span class="practice-pattern-stone practice-pattern-stone--${i === 1 ? 'white' : 'black'}" style="--x:${x+2};--y:${y+2}">${i+1}</span>`).join('');
    return `<label class="practice-pattern-card"><input type="radio" name="pattern" value="${id}"><span class="practice-pattern-board" aria-hidden="true">${stones}</span><span>${pattern.name} <small>${id}</small></span></label>`;
  }).join('')}</div></fieldset>`).join('');
}
