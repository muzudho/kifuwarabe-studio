import { mountLobby } from './lobby.js';
import { mountPracticeMatch } from './match.js';

const studioBase = new URL('../',import.meta.url);
const lobbyUrl = new URL('./',import.meta.url).href;
const portraitBase = new URL('./img/',import.meta.url);
const root = document.querySelector('[data-practice]');
const game = root.dataset.game;
if (!game) {
  const { chess960BackRank } = await import(new URL('chess/chess960.js', studioBase).href);
  mountLobby(root, { portraitBase, chess960BackRank, gameIcon: key => new URL(key + '/img/title.png', studioBase).href,
    matchPath: key => new URL(key + '/', lobbyUrl).href });
} else {
  await mountPracticeMatch(root, { game, studioBase, portraitBase, lobbyUrl });
}
