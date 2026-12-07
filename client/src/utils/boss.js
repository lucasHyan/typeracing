import { CUSTOM_DIFFICULTY, RACE_TEXTS } from "../raceTexts.js";

export const BOSS_SPRITE_SRC = "/bosses/slime_monster_spritesheet.png";
export const BOSS_FRAME_PX = 24;
export const BOSS_DURATION_SECONDS = 60;
export const MAX_BOSS_POOL_SIZE = 400;

const BOSS_VARIANTS = {
  Infantil: {
    name: "Slime Verde",
    filter: "hue-rotate(115deg) saturate(1.1)",
    accent: "#16A34A",
  },
  Iniciante: {
    name: "Slime Elétrica",
    filter: "hue-rotate(190deg) saturate(1.3) brightness(1.05)",
    accent: "#00A8E8",
  },
  Intermediário: {
    name: "Slime Sombria",
    filter: "hue-rotate(270deg) saturate(1.2) brightness(0.85)",
    accent: "#7C3AED",
  },
  Programador: {
    name: "Slime Suprema",
    filter: "none",
    accent: "#DC2626",
  },
  [CUSTOM_DIFFICULTY]: {
    name: "Slime Misteriosa",
    filter: "hue-rotate(40deg) saturate(1.2)",
    accent: "#D97706",
  },
};

export function getBossVariant(room) {
  const difficulty = room?.isCustomText
    ? CUSTOM_DIFFICULTY
    : room?.difficulty || "Iniciante";
  return BOSS_VARIANTS[difficulty] || BOSS_VARIANTS.Iniciante;
}

const EDGE_PUNCTUATION = /^[.,;:!?"'“”‘’()]+|[.,;:!?"'“”‘’()]+$/g;

function removeAccents(word) {
  return word.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function extractBossWords(texts, { isCode = false, stripAccents = false } = {}) {
  const words = new Set();
  texts.forEach((text) => {
    const tokens = isCode
      ? String(text).match(/[\p{L}_$][\p{L}\p{N}_$]*(?:\.[\p{L}_$][\p{L}\p{N}_$]*)*/gu) || []
      : String(text).split(/\s+/);
    tokens.forEach((token) => {
      let word = isCode ? token : token.replace(EDGE_PUNCTUATION, "");
      if (stripAccents) word = removeAccents(word);
      word = word.normalize("NFC");
      const length = [...word].length;
      if (length < 3 || length > 32) return;
      if (!/\p{L}/u.test(word)) return;
      words.add(word);
    });
  });
  return [...words].slice(0, MAX_BOSS_POOL_SIZE);
}

export function getBossWordPool(room) {
  if (room?.isCustomText && room.targetText) {
    return extractBossWords([room.targetText], {
      isCode: room.targetText.includes("\n"),
    });
  }
  const difficulty = room?.difficulty || "Iniciante";
  const texts = RACE_TEXTS[difficulty] || RACE_TEXTS.Iniciante;
  return extractBossWords(texts, {
    isCode: difficulty === "Programador",
    stripAccents: difficulty === "Infantil",
  });
}

export function getBossWordSample(room, count = 6) {
  const pool = getBossWordPool(room);
  const sample = [];
  const used = new Set();
  while (sample.length < Math.min(count, pool.length)) {
    const index = Math.floor(Math.random() * pool.length);
    if (used.has(index)) continue;
    used.add(index);
    sample.push(pool[index]);
  }
  return sample;
}

export function formatSeconds(milliseconds = 0) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}
