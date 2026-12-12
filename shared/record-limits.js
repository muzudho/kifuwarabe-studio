export const maxMoves = 2000;

export function recordedSeconds(value) {
  if (value == null || !/^\+?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds;
}
