export const GHOST_WPM_OPTIONS = [20, 40, 60];
export const MIN_GHOST_WPM = 5;
export const MAX_GHOST_WPM = 200;

export function clampGhostWpm(value) {
  if (String(value ?? "").trim() === "") return null;
  const wpm = Math.round(Number(value));
  if (!Number.isFinite(wpm)) return null;
  return Math.min(MAX_GHOST_WPM, Math.max(MIN_GHOST_WPM, wpm));
}

export const DEFAULT_GHOST_WPM = 40;
const CHARACTERS_PER_WORD = 5;

export function getGhostProgress({ wpm, startTime, textLength, now }) {
  if (!startTime || !textLength || !wpm) return 0;
  const elapsedMinutes = Math.max(0, now - startTime) / 60000;
  const typedCharacters = elapsedMinutes * wpm * CHARACTERS_PER_WORD;
  return Math.min(100, Math.floor((typedCharacters / textLength) * 100));
}

export function getGhostDurationMs({ wpm, textLength }) {
  if (!wpm || !textLength) return 0;
  return (textLength / (wpm * CHARACTERS_PER_WORD)) * 60000;
}
