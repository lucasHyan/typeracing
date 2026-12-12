import { RACE_TEXTS } from "../raceTexts.js";
import { extractBossWords } from "./boss.js";
import { SPEED_TEST_WORDS } from "./speedTestWords.js";

export const SPEED_TEST_DURATIONS = [15, 30, 60];
export const DEFAULT_SPEED_TEST_SECONDS = 30;
export const SPEED_TEST_LEVELS = [
  { id: "Infantil", label: "Fácil", hint: "Sem acentos" },
  { id: "Iniciante", label: "Médio", hint: "Palavras do dia a dia" },
  { id: "Intermediário", label: "Difícil", hint: "Palavras longas e acentos" },
];
const BEST_STORAGE_KEY = "typeracing_speed_test_best";
const WORDS_PER_BATCH = 80;

const poolCache = new Map();

const PLAIN_WORD = /^[a-z]+(?:-[a-z]+)*$/;
const ANY_WORD = /^\p{L}+(?:-\p{L}+)*$/u;

function getWordPool(level) {
  if (!poolCache.has(level)) {
    const isPlainOnly = level === "Infantil";
    const texts = RACE_TEXTS[level] || RACE_TEXTS.Iniciante;
    const words = [...(SPEED_TEST_WORDS[level] || []), ...extractBossWords(texts)]
      .map((word) => word.normalize("NFC").toLocaleLowerCase("pt-BR"))
      .filter((word) => [...word].length >= 2 && (isPlainOnly ? PLAIN_WORD : ANY_WORD).test(word));
    poolCache.set(level, [...new Set(words)]);
  }
  return poolCache.get(level);
}

export function generateWords(level, count = WORDS_PER_BATCH, previousWord = "") {
  const pool = getWordPool(level);
  const words = [];
  let last = previousWord;
  while (words.length < count) {
    const word = pool[Math.floor(Math.random() * pool.length)];
    if (word === last && pool.length > 1) continue;
    words.push(word);
    last = word;
  }
  return words;
}

export function getSpeedTestResult({ words, typedWords, currentInput, keystrokes, elapsedMs }) {
  const minutes = Math.max(1, elapsedMs) / 60000;
  let correctChars = 0;
  let typedChars = 0;
  let correctWords = 0;
  let wrongWords = 0;

  typedWords.forEach((typed, index) => {
    typedChars += [...typed].length + 1;
    if (typed === words[index]) {
      correctWords += 1;
      correctChars += [...typed].length + 1;
    } else {
      wrongWords += 1;
    }
  });

  const currentWord = words[typedWords.length] || "";
  typedChars += [...currentInput].length;
  if (currentInput && currentWord.startsWith(currentInput)) {
    correctChars += [...currentInput].length;
  }

  const totalKeystrokes = keystrokes.correct + keystrokes.wrong;
  return {
    wpm: Math.round(correctChars / 5 / minutes),
    rawWpm: Math.round(typedChars / 5 / minutes),
    accuracy: totalKeystrokes
      ? Math.round((keystrokes.correct / totalKeystrokes) * 1000) / 10
      : 0,
    correctWords,
    wrongWords,
    correctKeystrokes: keystrokes.correct,
    wrongKeystrokes: keystrokes.wrong,
  };
}

function getBestKey(level, seconds) {
  return `${level}:${seconds}`;
}

function readAllBest() {
  try {
    const stored = JSON.parse(localStorage.getItem(BEST_STORAGE_KEY) || "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

export function readBestWpm(level, seconds = DEFAULT_SPEED_TEST_SECONDS) {
  const stored = readAllBest();
  const value = stored[getBestKey(level, seconds)];
  if (Number.isFinite(value)) return value;
  const legacy = stored[level];
  return seconds === DEFAULT_SPEED_TEST_SECONDS && Number.isFinite(legacy) ? legacy : null;
}

export function saveBestWpm(level, seconds, wpm) {
  try {
    const stored = readAllBest();
    stored[getBestKey(level, seconds)] = wpm;
    localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    return;
  }
}
