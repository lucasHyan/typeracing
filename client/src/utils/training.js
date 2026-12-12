export const TRAINING_LESSONS = [
  {
    id: "lesson-1",
    label: "Lição 1 · F e J",
    title: "Lição 1: Posição Base — F e J",
    instruction:
      "Coloque o dedo indicador esquerdo na tecla F e o dedo indicador direito na tecla J (sinta os relevos nas teclas). Use as duas mãos sem olhar para o teclado!",
    focusKeys: ["F", "J"],
    supportKeys: [],
    masterTitle: "Mestre dos Indicadores!",
    steps: [
      "fff jjj fff jjj",
      "ff jj ff jj fj jf",
      "fjfj jfjf fjfj",
      "fff jjj fjf jfj",
      "fjjf jffj ffjj jjff",
      "fjfjf jfjfj fjjffjjffj",
    ],
  },
  {
    id: "lesson-2",
    label: "Lição 2 · D e K",
    title: "Lição 2: Dedos Médios — D e K",
    instruction:
      "Mantenha os dedos indicadores nas teclas F e J e posicione os dedos médios em D e K. Use as duas mãos sem olhar para o teclado!",
    focusKeys: ["D", "K"],
    supportKeys: ["F", "J"],
    masterTitle: "Mestre dos Dedos Médios!",
    steps: [
      "ddd kkk ddd kkk",
      "dd kk dd kk dk kd",
      "dkdk kdkd dkdk",
      "fd jk df kj fdjk",
      "fjdk kdjf dffk kjjk",
      "fjdkfjdk kdjfkdjf fddkjjkf",
    ],
  },
];

const BEST_STORAGE_KEY = "typeracing_training_best";
const MAX_SCORE = 1000;
const ACCURACY_WEIGHT = 0.6;
const SPEED_WEIGHT = 0.4;
const ACCURACY_FLOOR = 50;
const TARGET_WPM = 45;

const clamp = (value) => Math.min(1, Math.max(0, value));

export function getTrainingResult({ totalChars, errors, elapsedMs }) {
  const minutes = Math.max(1, elapsedMs) / 60000;
  const wpm = Math.round(totalChars / 5 / minutes);
  const accuracy = Math.round((totalChars / (totalChars + errors)) * 1000) / 10;
  const accuracyPoints = clamp((accuracy - ACCURACY_FLOOR) / (100 - ACCURACY_FLOOR));
  const speedPoints = clamp(wpm / TARGET_WPM);
  const score = Math.round(
    MAX_SCORE * (accuracyPoints * ACCURACY_WEIGHT + speedPoints * SPEED_WEIGHT),
  );
  return { wpm, accuracy, score, errors, elapsedMs };
}

export function getTrainingRank(score, masterTitle) {
  if (score >= 850) return { stars: 3, title: masterTitle };
  if (score >= 550) return { stars: 2, title: "Ótimo Ritmo!" };
  return { stars: 1, title: "Continue Praticando!" };
}

export function formatTrainingSeconds(ms) {
  return `${(ms / 1000).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}s`;
}

function readAllBest() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BEST_STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function readBestScore(lessonId) {
  const value = readAllBest()[lessonId];
  return Number.isFinite(value) ? value : null;
}

export function saveBestScore(lessonId, score) {
  try {
    localStorage.setItem(
      BEST_STORAGE_KEY,
      JSON.stringify({ ...readAllBest(), [lessonId]: score }),
    );
  } catch {
    return;
  }
}
