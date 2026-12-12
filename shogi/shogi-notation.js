export const shogiFileLabels = "１２３４５６７８９";
export const shogiRankLabels = {kanji: "一二三四五六七八九", icons: "ＡＢＣＤＥＦＧＨＩ"};

const pieceNames = {
  歩: "ポーン", 歩兵: "ポーン", 香: "ランス", 香車: "ランス",
  桂: "ナイト", 桂馬: "ナイト", 銀: "シルバー", 銀将: "シルバー",
  金: "ゴールド", 金将: "ゴールド", 玉: "キング", 王: "キング", 玉将: "キング", 王将: "キング",
  角: "ビショップ", 角行: "ビショップ", 飛: "ルック", 飛車: "ルック",
  と: "成りポーン", と金: "成りポーン", 杏: "成りランス", 成香: "成りランス",
  圭: "成りナイト", 成桂: "成りナイト", 全: "成りシルバー", 成銀: "成りシルバー",
  馬: "成りビショップ", 竜馬: "成りビショップ", 龍馬: "成りビショップ",
  竜: "成りルック", 龍: "成りルック", 竜王: "成りルック", 龍王: "成りルック",
};
const pieces = Object.keys(pieceNames).sort((a, b) => b.length - a.length);
const fullNames = pieces.filter(name => name.length > 1).join("|");
const shortNames = pieces.filter(name => name.length === 1 && name !== "と").join("");
const movePiece = `(?:${fullNames}|[${shortNames}])`;
const square = new RegExp(`(?<![0-9０-９])([1-9１-９])([${shogiRankLabels.kanji}])(?:(の|同)?(${movePiece})(?!道|筋|手|額|先))?`, "g");
const otherFullNames = pieces.filter(name => name.length > 1 && name !== "と金").join("|");
const fullPiece = new RegExp(`(?:(?<![${shortNames}車将兵])と金|${otherFullNames})(?!先|落ち)`, "g");
// Only short names clearly used as pieces, for example 「相手の金が」 or 「同角」.
const shortPiece = new RegExp(`(後手|先手|相手|自分|自|同|その|この|[\\s、。・をがのにはとでもへ]|^)(の)?([${shortNames}])(?=[をがのにはとでもへ、。・]|打|成|$)`, "g");
const owners = {後手: "後手の", 先手: "先手の", 相手: "相手の", 自分: "自分の", 自: "自分の"};

export function iconNotation(text) {
  return text.replace(square, (_, file, rank, joiner = "", piece = "") =>
    shogiFileLabels[Number(file.normalize("NFKC")) - 1] +
    shogiRankLabels.icons[shogiRankLabels.kanji.indexOf(rank)] + joiner + (pieceNames[piece] ?? "")
  ).replace(fullPiece, piece => pieceNames[piece])
    .replace(shortPiece, (_, prefix, joiner = "", piece) => (owners[prefix] ?? prefix + joiner) + pieceNames[piece]);
}

export function prepareArticleNotation(article) {
  if (!article) return [];
  const notation = [];
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.parentElement.closest("script, style, pre, code, button, svg, .shogi-static, .shogi-coordinates, #board, #white-hand, #black-hand, .shogi-hand-tray, .shogi-board-frame, .shogi-lesson-seek, [data-shogi-icons]")
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const kanji = node.textContent;
    const icons = iconNotation(kanji);
    if (icons !== kanji) notation.push({node, kanji, icons});
  }
  for (const node of article.querySelectorAll("[data-shogi-icons]")) {
    notation.push({node, kanji: node.textContent, icons: node.dataset.shogiIcons});
  }
  return notation;
}
