import { dotnet } from './_framework/dotnet.js?v=20261220-chess960';

const runtime = dotnet.create().then(async ({ getAssemblyExports, getConfig }) => {
  const exports = await getAssemblyExports(getConfig().mainAssemblyName);
  return exports.KifuwarabePractice.PracticeApi;
});

// One worker belongs to one match. The engine owns both the legal-move list
// and the record; the UI never decides whether a move is legal.
self.addEventListener('message', async ({ data }) => {
  const { id, command, args = [] } = data;
  try {
    const engine = await runtime;
    const method = { start: engine.StartWithVariant, play: engine.Play, think: engine.Think, resign: engine.Resign, adjudicate: engine.Adjudicate }[command];
    if (!method) throw new Error('対局コマンドが不明です。');
    self.postMessage({ id, state: JSON.parse(method(...args)) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
});
