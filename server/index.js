const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { performance } = require("node:perf_hooks");
const {
  limits,
  connectionGuard,
  createEventGuard,
  canCreateRoom,
  isJoinBlocked,
  recordFailedJoin,
  isLoadTestEnabled,
} = require("./security");

const parseAllowedOrigins = (value) => {
  const origins = String(value || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (origins.length === 0 || origins.includes("*")) return "*";
  return origins.length === 1 ? origins[0] : origins;
};
const CLIENT_ORIGIN = parseAllowedOrigins(process.env.CLIENT_ORIGIN);
const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: CLIENT_ORIGIN }));

app.get("/", (_req, res) => {
  res.json({ status: "ok", activeRooms: Object.keys(rooms).length });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: CLIENT_ORIGIN,
    methods: ["GET", "POST"],
  },
  maxHttpBufferSize: limits.maxPayloadBytes,
});

io.use(connectionGuard);

const rooms = {};
const DEFAULT_TEXT = "Programar todos os dias melhora sua lógica e velocidade.";
const RACE_START_COUNTDOWN_SECONDS = 3;
const FINISH_COUNTDOWN_MS = 20_000;
const FINISH_TIME_EXTENSION_MS = 10_000;
const MAX_PLAYERS_PER_ROOM = 15;
const RECONNECT_GRACE_WAITING_MS = 5_000;
const RECONNECT_GRACE_RACING_MS = 15_000;
const disconnectTimers = new Map();
const GAME_MODES = new Set(["classic", "collective", "team", "boss"]);
const BOSS_DURATION_MS = 60_000;
const BOSS_WORDS_PER_PLAYER = {
  Infantil: 18,
  Iniciante: 20,
  Intermediário: 22,
  Programador: 18,
  Customizado: 20,
};
const DEFAULT_BOSS_WORDS_PER_PLAYER = 20;
const MAX_BOSS_POOL_SIZE = 400;
const MAX_BOSS_WORD_LENGTH = 32;
const BOSS_FEED_LIMIT = 8;
const FALLBACK_BOSS_WORDS = [
  "teclado",
  "monitor",
  "codigo",
  "escola",
  "programa",
  "internet",
  "digitar",
  "mouse",
  "janela",
  "arquivo",
];
const TEAM_IDS = ["orange", "blue"];
const MIN_GHOST_WPM = 5;
const MAX_GHOST_WPM = 200;
const DEFAULT_GHOST_WPM = 40;
const REACTION_EMOJIS = new Set(["💀", "😂", "😭", "❤️", "🔥", "🎉"]);
const REACTION_MIN_INTERVAL_MS = 300;
const REACTION_BURST = 6;
const REACTION_REFILL_MS = 1_000;
const COLLECTIVE_TURN_MS = 15_000;
const MIN_COLLECTIVE_ROUNDS = 1;
const MAX_COLLECTIVE_ROUNDS = 5;
const DEFAULT_COLLECTIVE_ROUNDS = 2;
const MAX_COLLECTIVE_WORD_LENGTH = 24;
const COLLECTIVE_VISIBLE_WORDS = 2;
const VEHICLE_EMOJIS = new Set([
  "🚗",
  "🏎️",
  "🚙",
  "🚕",
  "🚓",
  "🚑",
  "🚒",
  "🚜",
  "🛵",
  "🚀",
]);

function generateRoomCode() {
  const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let roomCode;

  do {
    roomCode = "";
    for (let index = 0; index < 5; index += 1) {
      roomCode += characters[Math.floor(Math.random() * characters.length)];
    }
  } while (rooms[roomCode]);

  return roomCode;
}

function getRoomPlayerList(room) {
  return Object.values(room.players);
}

function getPublicPlayer(player) {
  const publicPlayer = { ...player };
  delete publicPlayer.socketId;
  delete publicPlayer.reactionTokens;
  delete publicPlayer.lastReactionAt;
  return publicPlayer;
}

function getPublicPlayerList(room) {
  return getRoomPlayerList(room).map(getPublicPlayer);
}

function findPlayerRoom(playerId) {
  return Object.values(rooms).find((room) =>
    Object.hasOwn(room.players, playerId),
  );
}

function getSocketPlayer(socket, room) {
  const player = room?.players[socket.data.playerId];
  return player?.socketId === socket.id ? player : null;
}

function getRoomSnapshot(room) {
  const players = Object.fromEntries(
    Object.entries(room.players).map(([playerId, player]) => [
      playerId,
      getPublicPlayer(player),
    ]),
  );

  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    countdownSeconds: room.countdownSeconds,
    countdownTargetText: room.countdownTargetText,
    finishSecondsRemaining: room.finishSecondsRemaining,
    raceEndAt: room.raceEndAt || null,
    difficulty: room.difficulty || "Iniciante",
    targetText: room.targetText,
    isCustomText: Boolean(room.isCustomText),
    startedAt: room.startedAt,
    players,
    results: room.results,
    gameMode: room.gameMode || "classic",
    collectiveRounds: room.collectiveRounds || DEFAULT_COLLECTIVE_ROUNDS,
    collective: getCollectivePublicState(room),
    collectivePhrase: room.status === "finished" ? room.collectivePhrase : null,
    teamResults: room.status === "finished" ? room.teamResults || null : null,
    isLocked: Boolean(room.isLocked),
    raceReactionsEnabled: room.raceReactionsEnabled !== false,
    ghost: {
      enabled: Boolean(room.ghost?.enabled),
      wpm: room.ghost?.wpm || DEFAULT_GHOST_WPM,
    },
    boss: getBossPublicState(room),
    bossResult: room.status === "finished" ? room.bossResult || null : null,
  };
}

function getBossPublicState(room) {
  const boss = room.boss;
  if (!boss) return null;
  return {
    hp: boss.hp,
    maxHp: boss.maxHp,
    endsAt: boss.endsAt,
    durationMs: BOSS_DURATION_MS,
    feed: boss.feed,
    damage: Object.fromEntries(
      Object.entries(boss.stats).map(([playerId, stats]) => [
        playerId,
        stats.words,
      ]),
    ),
  };
}

function cleanBossWordPool(value) {
  if (!Array.isArray(value)) return [];
  const words = new Set();
  for (const item of value.slice(0, MAX_BOSS_POOL_SIZE * 2)) {
    if (typeof item !== "string") continue;
    const word = item.replace(/[\u0000-\u001F\u007F]/g, "").trim();
    if (!word || /\s/.test(word) || [...word].length > MAX_BOSS_WORD_LENGTH) {
      continue;
    }
    words.add(word);
    if (words.size >= MAX_BOSS_POOL_SIZE) break;
  }
  return [...words];
}

function getBossWordPool(room, requestedWords) {
  const pool = cleanBossWordPool(requestedWords);
  if (pool.length > 0) return pool;
  const fromText = cleanBossWordPool(
    (room.targetText || "").split(/\s+/).map((word) =>
      word.replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, ""),
    ),
  ).filter((word) => [...word].length >= 2);
  return fromText.length > 0 ? fromText : FALLBACK_BOSS_WORDS;
}

function pickBossWord(pool, previousWord) {
  if (pool.length === 1) return pool[0];
  let word = previousWord;
  while (word === previousWord) {
    word = pool[Math.floor(Math.random() * pool.length)];
  }
  return word;
}

function emitBossWord(room, player) {
  const stats = room.boss?.stats[player.id];
  if (!stats || !player.socketId) return;
  io.to(player.socketId).emit("boss_word", {
    roomCode: room.code,
    word: stats.word,
    wordNumber: stats.words + 1,
  });
}

function clearBossTimer(room) {
  if (room.boss?.timeout) clearTimeout(room.boss.timeout);
  if (room.boss) room.boss.timeout = null;
}

function startBossBattle(room) {
  const racers = getRacers(room);
  const wordsPerPlayer =
    BOSS_WORDS_PER_PLAYER[room.isCustomText ? "Customizado" : room.difficulty] ||
    DEFAULT_BOSS_WORDS_PER_PLAYER;
  const maxHp = Math.max(wordsPerPlayer, racers.length * wordsPerPlayer);
  const pool = room.bossWordPool?.length
    ? room.bossWordPool
    : getBossWordPool(room);
  room.boss = {
    hp: maxHp,
    maxHp,
    endsAt: room.startedAt + BOSS_DURATION_MS,
    pool,
    feed: [],
    stats: Object.fromEntries(
      racers.map((player) => [
        player.id,
        {
          word: pickBossWord(pool, null),
          words: 0,
          chars: 0,
          errors: 0,
          missedKeys: {},
        },
      ]),
    ),
    timeout: setTimeout(() => finishBossBattle(room, "timeout"), BOSS_DURATION_MS),
  };
}

function getBossResults(room, endedAt) {
  const boss = room.boss;
  const elapsedMs = Math.max(1, Math.min(BOSS_DURATION_MS, endedAt - room.startedAt));
  const totalDamage = Object.values(boss.stats).reduce(
    (sum, stats) => sum + stats.words,
    0,
  );
  return getRoomPlayerList(room)
    .filter((player) => boss.stats[player.id])
    .map((player) => {
      const stats = boss.stats[player.id];
      const typed = stats.chars;
      return {
        ...getPublicPlayer(player),
        damage: stats.words,
        wordsDefeated: stats.words,
        contribution: totalDamage
          ? Math.round((stats.words / totalDamage) * 1000) / 10
          : 0,
        wpm: Math.round(typed / 5 / (elapsedMs / 60000)),
        accuracy:
          typed + stats.errors > 0
            ? Math.round((typed / (typed + stats.errors)) * 1000) / 10
            : 0,
        charsTyped: typed,
        errors: stats.errors,
        missedKeys: stats.missedKeys,
        progress: totalDamage
          ? Math.round((stats.words / totalDamage) * 100)
          : 0,
        elapsedMs,
        isFinished: false,
      };
    })
    .sort(
      (first, second) =>
        second.damage - first.damage ||
        second.wpm - first.wpm ||
        second.accuracy - first.accuracy,
    )
    .map((player, index) => ({ ...player, place: index + 1 }));
}

function finishBossBattle(room, outcome) {
  if (room.status !== "racing" || !room.boss) return;
  clearBossTimer(room);
  const endedAt = Date.now();
  const boss = room.boss;
  room.status = "finished";
  room.results = getBossResults(room, endedAt);
  room.bossResult = {
    outcome,
    maxHp: boss.maxHp,
    hpLeft: Math.max(0, boss.hp),
    damageDealt: boss.maxHp - Math.max(0, boss.hp),
    elapsedMs: Math.min(BOSS_DURATION_MS, endedAt - room.startedAt),
    remainingMs: Math.max(0, boss.endsAt - endedAt),
    durationMs: BOSS_DURATION_MS,
  };
  room.boss = null;
  getRoomPlayerList(room).forEach((player) => {
    player.isSpectator = false;
  });
  io.to(room.code).emit("race_finished", {
    roomCode: room.code,
    players: getPublicPlayerList(room),
    results: room.results,
    gameMode: "boss",
    bossResult: room.bossResult,
  });
}

function canSendReaction(room, player) {
  if (room.status === "waiting" || room.status === "finished") return true;
  if (room.status === "racing") {
    if (room.raceReactionsEnabled === false) return false;
    return player.isFinished || player.isSpectator || player.isProjector;
  }
  return false;
}

function getTeamCounts(room) {
  const counts = Object.fromEntries(TEAM_IDS.map((team) => [team, 0]));
  getRacers(room).forEach((player) => {
    if (player.team in counts) counts[player.team] += 1;
  });
  return counts;
}

function clearTeamsOfNonRacers(room) {
  getRoomPlayerList(room).forEach((player) => {
    if (player.isProjector || player.isSpectator) player.team = null;
  });
}

function assignMissingTeams(room) {
  if (room.gameMode !== "team") return;
  clearTeamsOfNonRacers(room);
  const counts = getTeamCounts(room);
  getRacers(room).forEach((player) => {
    if (TEAM_IDS.includes(player.team)) return;
    const team = TEAM_IDS.reduce((smallest, candidate) =>
      counts[candidate] < counts[smallest] ? candidate : smallest,
    );
    player.team = team;
    counts[team] += 1;
  });
}

function distributeTeams(room, players) {
  clearTeamsOfNonRacers(room);
  players.forEach((player, index) => {
    player.team = TEAM_IDS[index % TEAM_IDS.length];
  });
}

function getTeamResults(results) {
  const average = (values) =>
    values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : 0;

  const teams = TEAM_IDS.map((team) => {
    const members = results.filter((player) => player.team === team);
    if (members.length === 0) return null;
    const typed = members.reduce((sum, player) => sum + (player.charsTyped || 0), 0);
    const errors = members.reduce((sum, player) => sum + (player.errors || 0), 0);
    const allFinished = members.every((player) => player.isFinished);
    return {
      team,
      memberIds: members.map((player) => player.id),
      memberCount: members.length,
      exactProgress: average(members.map((player) => player.progress || 0)),
      exactWpm: average(members.map((player) => player.wpm || 0)),
      accuracy:
        typed + errors > 0
          ? Math.round((typed / (typed + errors)) * 1000) / 10
          : 0,
      completedMs: allFinished
        ? Math.max(...members.map((player) => player.elapsedMs || 0))
        : null,
    };
  }).filter(Boolean);

  return teams
    .sort((first, second) => {
      if ((first.completedMs === null) !== (second.completedMs === null)) {
        return first.completedMs === null ? 1 : -1;
      }
      if (first.completedMs !== null && first.completedMs !== second.completedMs) {
        return first.completedMs - second.completedMs;
      }
      return (
        second.exactProgress - first.exactProgress ||
        second.exactWpm - first.exactWpm ||
        second.accuracy - first.accuracy
      );
    })
    .map(({ exactProgress, exactWpm, ...team }, index) => ({
      ...team,
      averageProgress: Math.round(exactProgress),
      averageWpm: Math.round(exactWpm),
      place: index + 1,
      isWinner: index === 0,
    }));
}

function getCollectivePublicState(room) {
  const collective = room.collective;
  if (!collective) return null;
  return {
    round: collective.round,
    totalRounds: collective.totalRounds,
    turnNumber: collective.turnIndex + 1,
    turnsPerRound: collective.turnOrder.length,
    turnEndsAt: collective.turnEndsAt,
    turnDurationMs: COLLECTIVE_TURN_MS,
    wordCount: collective.words.length,
  };
}

function shuffle(list) {
  const shuffled = [...list];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

function emitCollectiveState(room) {
  const state = getCollectivePublicState(room);
  if (!state) return;
  const turnPlayerId = room.collective.turnOrder[room.collective.turnIndex];
  getRoomPlayerList(room).forEach((player) => {
    if (!player.socketId) return;
    const isMyTurn = player.id === turnPlayerId;
    io.to(player.socketId).emit("collective_state", {
      roomCode: room.code,
      collective: state,
      isMyTurn,
      previousWords: isMyTurn
        ? room.collective.words
            .slice(-COLLECTIVE_VISIBLE_WORDS)
            .map(({ word }) => word)
        : [],
    });
  });
}

function clearCollectiveTimer(room) {
  if (!room.collective) return;
  if (room.collective.turnTimeout) clearTimeout(room.collective.turnTimeout);
  room.collective.turnTimeout = null;
}

function cleanCollectiveRounds(value, fallback = DEFAULT_COLLECTIVE_ROUNDS) {
  const rounds = Number(value);
  if (!Number.isInteger(rounds)) return fallback;
  return Math.min(MAX_COLLECTIVE_ROUNDS, Math.max(MIN_COLLECTIVE_ROUNDS, rounds));
}

function cleanCollectiveWord(value) {
  if (typeof value !== "string") return { error: "Digite uma palavra." };
  const word = value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!word) return { error: "Digite uma palavra." };
  if (/\s/.test(word)) return { error: "Digite apenas uma palavra por vez." };
  if ([...word].length > MAX_COLLECTIVE_WORD_LENGTH) {
    return {
      error: `A palavra pode ter no máximo ${MAX_COLLECTIVE_WORD_LENGTH} letras.`,
    };
  }
  return { word };
}

function startCollectiveTurn(room) {
  const collective = room.collective;
  clearCollectiveTimer(room);
  collective.turnEndsAt = Date.now() + COLLECTIVE_TURN_MS;
  collective.turnTimeout = setTimeout(
    () => advanceCollectiveTurn(room),
    COLLECTIVE_TURN_MS,
  );
  emitCollectiveState(room);
}

function continueCollectiveFromCurrentTurn(room) {
  const collective = room.collective;
  if (collective.turnIndex >= collective.turnOrder.length) {
    collective.round += 1;
    collective.turnIndex = 0;
  }
  if (
    collective.turnOrder.length === 0 ||
    collective.round > collective.totalRounds
  ) {
    finishCollectiveGame(room);
    return;
  }
  startCollectiveTurn(room);
}

function advanceCollectiveTurn(room) {
  if (room.status !== "collective" || !room.collective) return;
  clearCollectiveTimer(room);
  room.collective.turnIndex += 1;
  continueCollectiveFromCurrentTurn(room);
}

function removeCollectiveParticipant(room, playerId) {
  if (room.status !== "collective" || !room.collective) return;
  const collective = room.collective;
  const index = collective.turnOrder.indexOf(playerId);
  if (index === -1) return;
  const wasCurrentTurn = index === collective.turnIndex;
  collective.turnOrder.splice(index, 1);
  if (index < collective.turnIndex) collective.turnIndex -= 1;
  if (wasCurrentTurn || collective.turnOrder.length === 0) {
    clearCollectiveTimer(room);
    continueCollectiveFromCurrentTurn(room);
    return;
  }
  emitCollectiveState(room);
}

function startCollectiveGame(room, fallbackText) {
  clearStartCountdown(room);
  clearFinishTimer(room);
  clearCollectiveTimer(room);
  resetRoomRaceState(room);
  room.status = "collective";
  room.startedAt = Date.now();
  room.results = [];
  room.collectivePhrase = null;
  room.collectiveFallbackText = cleanTargetText(fallbackText, room.targetText);
  room.collective = {
    round: 1,
    totalRounds: cleanCollectiveRounds(room.collectiveRounds),
    turnIndex: 0,
    turnOrder: shuffle(getRacers(room).map((player) => player.id)),
    words: [],
    turnEndsAt: null,
    turnTimeout: null,
  };
  io.to(room.code).emit("collective_started", {
    roomCode: room.code,
    room: getRoomSnapshot(room),
  });
  startCollectiveTurn(room);
}

function finishCollectiveGame(room) {
  clearCollectiveTimer(room);
  const words = room.collective?.words || [];
  room.collective = null;
  room.collectivePhrase = words.length
    ? words.map(({ playerId, name, color, word }) => ({
        playerId,
        name,
        color,
        word,
      }))
    : null;

  const canRace = getRoomPlayerList(room).some((player) => !player.isProjector);
  if (!canRace) {
    room.status = "waiting";
    room.collectivePhrase = null;
    resetRoomRaceState(room);
    io.to(room.code).emit("room_lobby", { room: getRoomSnapshot(room) });
    return;
  }

  const phraseText = words.map(({ word }) => word).join(" ");
  startRaceCountdown(room, phraseText || room.collectiveFallbackText);
}

function startNextGame(room, targetText, bossWords) {
  if (!hasRacers(room)) return;
  if (room.gameMode === "collective") {
    startCollectiveGame(room, targetText);
    return;
  }
  if (room.gameMode === "team") {
    assignMissingTeams(room);
    const counts = getTeamCounts(room);
    if (TEAM_IDS.some((team) => counts[team] === 0)) {
      const host = room.players[room.hostId];
      if (host?.socketId) {
        io.to(host.socketId).emit(
          "error_message",
          "Cada equipe precisa de pelo menos 1 jogador.",
        );
      }
      return;
    }
  }
  room.collectivePhrase = null;
  room.bossResult = null;
  room.bossWordPool =
    room.gameMode === "boss" ? getBossWordPool(room, bossWords) : null;
  startRaceCountdown(room, targetText);
}

function isValidPlayerId(playerId) {
  return (
    typeof playerId === "string" &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(playerId)
  );
}

function cleanPlayerName(value, fallback) {
  const name = typeof value === "string" ? value.trim().slice(0, 18) : "";
  return name || fallback;
}

function cleanColor(value, fallback) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value)
    ? value
    : fallback;
}

const MIN_CUSTOM_TEXT_LENGTH = 10;

function cleanTargetText(value, fallback = DEFAULT_TEXT) {
  if (typeof value !== "string") return fallback;
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim()
    .slice(0, 1000);
  return text || fallback;
}

function createPlayer(id, name, color, socketId) {
  return {
    id,
    name,
    color,
    socketId,
    emoji: "🚗",
    progress: 0,
    input: "",
    wpm: 0,
    errors: 0,
    missedKeys: {},
    isSpectator: false,
    isProjector: false,
    team: null,
    reactionTokens: REACTION_BURST,
    lastReactionAt: 0,
    isFinished: false,
    elapsedMs: null,
    finishTime: null,
  };
}

function resetRoomRaceState(room) {
  room.raceEndAt = null;
  room.finishDeadline = null;
  room.finishSecondsRemaining = null;
  Object.values(room.players).forEach((player) => {
    player.progress = 0;
    player.input = "";
    player.wpm = 0;
    player.errors = 0;
    player.missedKeys = {};
    player.isSpectator = false;
    player.isFinished = false;
    player.elapsedMs = null;
    player.finishTime = null;
  });
}

const MAX_MISSED_KEYS = 64;
function sanitizeMissedKeys(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value)
    .filter(
      ([key, count]) =>
        typeof key === "string" &&
        [...key].length === 1 &&
        Number.isSafeInteger(count) &&
        count > 0 &&
        count <= 10_000,
    )
    .slice(0, MAX_MISSED_KEYS);
  return Object.fromEntries(entries);
}

function getAccuracy(player) {
  const typed = (player.input || "").length;
  const errors = Math.max(0, player.errors || 0);
  if (typed + errors === 0) return 0;
  return Math.round((typed / (typed + errors)) * 1000) / 10;
}

function getRacers(room) {
  return getRoomPlayerList(room).filter(
    (player) => !player.isSpectator && !player.isProjector,
  );
}

function hasRacers(room) {
  if (getRacers(room).length > 0) return true;
  const host = room.players[room.hostId];
  if (host?.socketId) {
    io.to(host.socketId).emit(
      "error_message",
      "Não há jogadores para correr. Desative o modo projetor ou aguarde alguém entrar.",
    );
  }
  return false;
}

function getResults(room) {
  const elapsedAtFinish = Date.now() - room.startedAt;
  const normalizedPlayers = getRacers(room).map((player) => {
    const elapsedMs = Math.max(
      1,
      player.isFinished ? player.elapsedMs || elapsedAtFinish : elapsedAtFinish,
    );
    const progress = Math.max(0, Math.min(100, player.progress || 0));
    const wpm = player.isFinished
      ? player.wpm || 0
      : Math.round(player.input.length / 5 / (elapsedMs / 60000));

    return {
      ...getPublicPlayer(player),
      progress,
      wpm,
      elapsedMs: Math.max(0, elapsedMs),
      errors: Math.max(0, player.errors || 0),
      missedKeys: player.missedKeys || {},
      accuracy: getAccuracy(player),
      charsTyped: (player.input || "").length,
      totalChars: room.targetText.length,
    };
  });

  return normalizedPlayers
    .sort((first, second) => {
      if (first.isFinished !== second.isFinished)
        return first.isFinished ? -1 : 1;
      if (first.isFinished)
        return (first.elapsedMs || 0) - (second.elapsedMs || 0);
      return (
        (second.progress || 0) - (first.progress || 0) ||
        (second.wpm || 0) - (first.wpm || 0)
      );
    })
    .map((player, index) => ({ ...player, place: index + 1 }));
}

function clearFinishTimer(room) {
  if (room.finishTimeout) clearTimeout(room.finishTimeout);
  room.finishTimeout = null;
  room.finishDeadline = null;
  room.raceEndAt = null;
  room.finishSecondsRemaining = null;
}

function clearStartCountdown(room) {
  if (room.countdownTimeout) clearTimeout(room.countdownTimeout);
  room.countdownTimeout = null;
  room.countdownSeconds = null;
  room.countdownTargetText = null;
}

function finishRace(room) {
  if (room.status !== "racing" || room.boss) return;

  clearFinishTimer(room);
  room.status = "finished";
  room.results = getResults(room);
  room.teamResults =
    room.gameMode === "team" ? getTeamResults(room.results) : null;
  getRoomPlayerList(room).forEach((player) => {
    player.isSpectator = false;
  });
  io.to(room.code).emit("race_finished", {
    roomCode: room.code,
    players: getPublicPlayerList(room),
    results: room.results,
    ...(room.collectivePhrase
      ? { gameMode: "collective", collectivePhrase: room.collectivePhrase }
      : {}),
    ...(room.teamResults
      ? { gameMode: "team", teamResults: room.teamResults }
      : {}),
  });
}

function scheduleFinishTimer(room) {
  if (room.finishTimeout) clearTimeout(room.finishTimeout);
  if (!room.raceEndAt) return;
  const remainingMs = room.raceEndAt - Date.now();
  if (remainingMs <= 0) {
    finishRace(room);
    return;
  }
  room.finishSecondsRemaining = Math.ceil(remainingMs / 1000);
  io.to(room.code).emit("race_timer", {
    roomCode: room.code,
    secondsRemaining: room.finishSecondsRemaining,
    raceEndAt: room.raceEndAt,
  });
  room.finishTimeout = setTimeout(
    () => scheduleFinishTimer(room),
    Math.min(1000, remainingMs),
  );
}

function startFinishTimer(room) {
  if (room.raceEndAt) return;
  room.raceEndAt = Date.now() + FINISH_COUNTDOWN_MS;
  room.finishDeadline = room.raceEndAt;
  scheduleFinishTimer(room);
}

function clearDisconnectTimer(playerId) {
  const timeoutId = disconnectTimers.get(playerId);
  if (timeoutId) clearTimeout(timeoutId);
  disconnectTimers.delete(playerId);
}

function closeRoom(room, message) {
  io.to(room.code).emit("room_closed", message);
  clearBossTimer(room);
  clearCollectiveTimer(room);
  clearStartCountdown(room);
  clearFinishTimer(room);
  Object.keys(room.players).forEach(clearDisconnectTimer);
  io.socketsLeave(room.code);
  delete rooms[room.code];
}

function removePlayerFromRoom(room, playerId, hostLeftMessage) {
  clearDisconnectTimer(playerId);
  if (!room.players[playerId]) return;

  if (room.hostId === playerId) {
    closeRoom(room, hostLeftMessage);
    return;
  }

  const { socketId } = room.players[playerId];
  delete room.players[playerId];
  io.sockets.sockets.get(socketId)?.leave(room.code);

  if (Object.keys(room.players).length === 0) {
    clearBossTimer(room);
    clearCollectiveTimer(room);
    clearStartCountdown(room);
    clearFinishTimer(room);
    delete rooms[room.code];
    return;
  }

  io.to(room.code).emit("update_players", {
    roomCode: room.code,
    players: getPublicPlayerList(room),
  });
  removeCollectiveParticipant(room, playerId);
  if (room.boss && getRacers(room).length === 0) {
    finishBossBattle(room, "timeout");
    return;
  }
  finishRaceIfReady(room);
}

function finishRaceIfReady(room) {
  if (room.status !== "racing" || room.boss) return;
  if (getRoomPlayerList(room).length === 0) return;
  const racers = getRacers(room);
  if (!racers.every((player) => player.isFinished)) return;

  finishRace(room);
}

function startRace(room, targetText) {
  clearStartCountdown(room);
  clearFinishTimer(room);
  resetRoomRaceState(room);
  room.status = "racing";
  room.targetText = cleanTargetText(targetText, room.targetText);
  room.startedAt = Date.now();
  room.results = [];
  clearBossTimer(room);
  room.boss = null;
  if (room.gameMode === "boss") startBossBattle(room);

  io.to(room.code).emit("race_started", {
    roomCode: room.code,
    targetText: room.targetText,
    startTime: room.startedAt,
    players: getPublicPlayerList(room),
    ...(room.boss ? { boss: getBossPublicState(room) } : {}),
  });
  if (room.boss) {
    getRacers(room).forEach((player) => emitBossWord(room, player));
  }
}

function tickRaceCountdown(room, secondsRemaining) {
  if (room.status !== "countdown") return;
  if (secondsRemaining <= 0) {
    startRace(room, room.countdownTargetText);
    return;
  }

  room.countdownSeconds = secondsRemaining;
  io.to(room.code).emit("race_countdown", {
    roomCode: room.code,
    targetText: room.countdownTargetText,
    secondsRemaining,
  });
  room.countdownTimeout = setTimeout(
    () => tickRaceCountdown(room, secondsRemaining - 1),
    1000,
  );
}

function startRaceCountdown(room, targetText) {
  clearStartCountdown(room);
  resetRoomRaceState(room);
  room.status = "countdown";
  room.countdownTargetText = cleanTargetText(targetText, room.targetText);
  tickRaceCountdown(room, RACE_START_COUNTDOWN_SECONDS);
}

io.on("connection", (socket) => {
  console.log(`Client connected: ${socket.id}`);
  socket.use(createEventGuard(socket));

  socket.on("reconnect_player", (data = {}) => {
    const playerId = data.playerId;
    if (!isValidPlayerId(playerId)) return;

    const room = findPlayerRoom(playerId);
    if (!room) return;

    const player = room.players[playerId];
    clearDisconnectTimer(playerId);
    if (player.socketId && player.socketId !== socket.id) {
      const previousSocket = io.sockets.sockets.get(player.socketId);
      if (previousSocket) {
        previousSocket.leave(room.code);
        previousSocket.data.playerId = null;
      }
    }

    socket.data.playerId = playerId;
    player.socketId = socket.id;
    socket.join(room.code);
    socket.emit("player_reconnected", {
      roomCode: room.code,
      room: getRoomSnapshot(room),
    });
    io.to(room.code).emit("update_players", {
      roomCode: room.code,
      players: getPublicPlayerList(room),
    });
    if (room.status === "collective") emitCollectiveState(room);
    if (room.status === "racing" && room.boss) emitBossWord(room, player);
  });

  socket.on("create_room", (data = {}) => {
    const playerId = data.playerId;
    if (!isValidPlayerId(playerId)) {
      socket.emit("error_message", "A identificação do jogador é inválida.");
      return;
    }
    if (findPlayerRoom(playerId)) {
      socket.emit("error_message", "Você já está em uma sala.");
      return;
    }
    const creationError = canCreateRoom(socket.data.clientIp, rooms);
    if (creationError) {
      socket.emit("error_message", creationError);
      return;
    }

    const roomCode = generateRoomCode();
    const room = {
      code: roomCode,
      hostId: playerId,
      status: "waiting",
      countdownSeconds: null,
      countdownTargetText: null,
      countdownTimeout: null,
      finishDeadline: null,
      finishTimeout: null,
      finishSecondsRemaining: null,
      raceEndAt: null,
      difficulty: "Iniciante",
      targetText: cleanTargetText(data.targetText),
      isCustomText: false,
      gameMode: "classic",
      collectiveRounds: DEFAULT_COLLECTIVE_ROUNDS,
      collective: null,
      collectivePhrase: null,
      boss: null,
      bossResult: null,
      bossWordPool: null,
      creatorIp: socket.data.clientIp,
      isLocked: false,
      raceReactionsEnabled: true,
      ghost: { enabled: false, wpm: DEFAULT_GHOST_WPM },
      players: {
        [playerId]: createPlayer(
          playerId,
          cleanPlayerName(data.playerName, "Dono da sala"),
          cleanColor(data.carColor, "#2563eb"),
          socket.id,
        ),
      },
      results: [],
    };

    socket.data.playerId = playerId;
    rooms[roomCode] = room;
    socket.join(roomCode);
    socket.emit("room_created", { roomCode, room: getRoomSnapshot(room) });
  });

  socket.on("join_room", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const playerId = data.playerId;

    if (isJoinBlocked(socket.data.clientIp)) {
      socket.emit(
        "error_message",
        "Muitas tentativas com códigos inválidos. Aguarde um minuto.",
      );
      return;
    }
    if (!isValidPlayerId(playerId)) {
      socket.emit("error_message", "A identificação do jogador é inválida.");
      return;
    }
    if (findPlayerRoom(playerId)) {
      socket.emit("error_message", "Você já está em uma sala.");
      return;
    }

    if (!room) {
      recordFailedJoin(socket.data.clientIp);
      socket.emit("error_message", "Sala não encontrada.");
      return;
    }
    if (room.isLocked) {
      socket.emit(
        "error_message",
        "Esta sala está fechada pelo organizador no momento. Peça para ele liberar a entrada.",
      );
      return;
    }
    if (Object.keys(room.players).length >= MAX_PLAYERS_PER_ROOM) {
      socket.emit(
        "error_message",
        `A sala está cheia (máximo de ${MAX_PLAYERS_PER_ROOM} jogadores).`,
      );
      return;
    }

    room.players[playerId] = createPlayer(
      playerId,
      cleanPlayerName(data.playerName, "Jogador"),
      cleanColor(data.carColor, "#dc2626"),
      socket.id,
    );
    if (room.status === "racing" || room.status === "collective") {
      room.players[playerId].isSpectator = true;
    }
    if (room.status === "waiting") assignMissingTeams(room);

    socket.data.playerId = playerId;
    socket.join(roomCode);
    socket.emit("joined_successfully", {
      roomCode,
      room: getRoomSnapshot(room),
    });
    io.to(roomCode).emit("player_joined", { room: getRoomSnapshot(room) });
    io.to(roomCode).emit("update_players", {
      roomCode,
      players: getPublicPlayerList(room),
    });
  });

  socket.on("update_player_customization", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);

    if (!room || room.status !== "waiting" || !player) {
      socket.emit(
        "error_message",
        "A personalização só pode ser alterada na sala de espera.",
      );
      return;
    }

    if (
      data.color !== undefined &&
      (typeof data.color !== "string" || !/^#[\da-f]{6}$/i.test(data.color))
    ) {
      socket.emit("error_message", "A cor selecionada não é válida.");
      return;
    }

    if (
      data.emoji !== undefined &&
      (typeof data.emoji !== "string" || !VEHICLE_EMOJIS.has(data.emoji))
    ) {
      socket.emit("error_message", "O emoji selecionado não está disponível.");
      return;
    }

    if (data.color !== undefined) player.color = data.color;
    if (data.emoji !== undefined) player.emoji = data.emoji;

    io.to(roomCode).emit("player_customization_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("start_race", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];

    if (!room) {
      socket.emit("error_message", "Sala não encontrada.");
      return;
    }
    if (
      room.hostId !== socket.data.playerId ||
      !getSocketPlayer(socket, room)
    ) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode iniciar a corrida.",
      );
      return;
    }
    if (room.status !== "waiting") {
      socket.emit("error_message", "A corrida desta sala já foi iniciada.");
      return;
    }

    startNextGame(room, data.targetText, data.bossWords);
  });

  socket.on("boss_attack", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);
    if (!room || !player || room.status !== "racing" || !room.boss) return;
    const boss = room.boss;
    const stats = boss.stats[player.id];
    if (!stats || boss.hp <= 0 || Date.now() >= boss.endsAt) return;

    if (Number.isSafeInteger(data.errors) && data.errors >= stats.errors) {
      stats.errors = Math.min(data.errors, 100_000);
    }
    const missedKeys = sanitizeMissedKeys(data.missedKeys);
    if (missedKeys) stats.missedKeys = missedKeys;

    if (typeof data.word !== "string" || data.word !== stats.word) {
      emitBossWord(room, player);
      return;
    }

    stats.words += 1;
    stats.chars += [...stats.word].length + 1;
    boss.hp = Math.max(0, boss.hp - 1);
    const hit = {
      id: `${player.id}-${stats.words}`,
      playerId: player.id,
      name: player.name,
      color: player.color,
      word: stats.word,
      damage: 1,
      at: Date.now(),
    };
    boss.feed = [hit, ...boss.feed].slice(0, BOSS_FEED_LIMIT);
    stats.word = pickBossWord(boss.pool, stats.word);

    io.to(room.code).emit("boss_hit", {
      roomCode: room.code,
      hit,
      hp: boss.hp,
      maxHp: boss.maxHp,
    });
    if (boss.hp <= 0) {
      finishBossBattle(room, "defeated");
      return;
    }
    emitBossWord(room, player);
  });

  socket.on("send_progress", (data = {}) => {
    const roomCode = String(data.roomCode || data.roomId || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);

    if (
      !room ||
      room.status !== "racing" ||
      !player ||
      player.isFinished ||
      player.isSpectator ||
      player.isProjector
    ) {
      return;
    }

    const input =
      typeof data.input === "string"
        ? data.input.slice(0, room.targetText.length)
        : "";
    const elapsedMs = Math.max(1, Date.now() - room.startedAt);
    player.progress = Math.min(
      100,
      Math.round((input.length / room.targetText.length) * 100),
    );
    player.input = input;
    player.wpm = Math.round(input.length / 5 / (elapsedMs / 60000));
    if (Number.isSafeInteger(data.errors) && data.errors >= 0) {
      player.errors = data.errors;
    }
    const missedKeys = sanitizeMissedKeys(data.missedKeys);
    if (missedKeys) player.missedKeys = missedKeys;

    if (input === room.targetText) {
      player.isFinished = true;
      player.elapsedMs = elapsedMs;
      player.finishTime = Date.now();
      startFinishTimer(room);
    }

    const players = getRoomPlayerList(room);
    io.to(roomCode).emit("update_players", {
      roomCode,
      players: getPublicPlayerList(room),
    });
    finishRaceIfReady(room);
  });

  const handleAddRaceTime = (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];

    if (!room || !getSocketPlayer(socket, room)) {
      socket.emit("error_message", "Você não está nesta sala.");
      return;
    }
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode aumentar o tempo.",
      );
      return;
    }
    if (room.status !== "racing") {
      socket.emit("error_message", "A partida não está em andamento.");
      return;
    }
    if (room.boss) {
      socket.emit(
        "error_message",
        "A Batalha contra o Chefão tem tempo fixo de 60 segundos.",
      );
      return;
    }

    room.raceEndAt = (room.raceEndAt || Date.now()) + FINISH_TIME_EXTENSION_MS;
    room.finishDeadline = room.raceEndAt;
    scheduleFinishTimer(room);
  };

  socket.on("add_race_time", handleAddRaceTime);
  socket.on("extend_race_timer", handleAddRaceTime);

  socket.on("start_another_race", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];

    if (!room) {
      socket.emit("error_message", "Sala não encontrada.");
      return;
    }
    if (
      room.hostId !== socket.data.playerId ||
      !getSocketPlayer(socket, room)
    ) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode iniciar outra partida.",
      );
      return;
    }
    if (room.status !== "finished") {
      socket.emit("error_message", "A partida atual ainda não foi finalizada.");
      return;
    }

    startNextGame(room, data.targetText, data.bossWords);
  });

  socket.on("return_to_lobby", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];

    if (!room || !getSocketPlayer(socket, room)) {
      socket.emit("error_message", "Você não está nesta sala.");
      return;
    }
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode voltar ao lobby.",
      );
      return;
    }
    if (room.status !== "finished") {
      socket.emit("error_message", "A partida atual ainda não foi finalizada.");
      return;
    }

    room.status = "waiting";
    room.targetText = cleanTargetText(data.targetText, room.targetText);
    room.results = [];
    clearCollectiveTimer(room);
    room.collective = null;
    room.collectivePhrase = null;
    room.teamResults = null;
    clearBossTimer(room);
    room.boss = null;
    room.bossResult = null;
    room.bossWordPool = null;
    clearFinishTimer(room);
    clearStartCountdown(room);
    resetRoomRaceState(room);
    assignMissingTeams(room);

    const lobbyRoom = getRoomSnapshot(room);
    io.to(roomCode).emit("room_lobby", { room: lobbyRoom });
    io.to(roomCode).emit("returned_to_lobby", { room: lobbyRoom });
  });

  socket.on("leave_room", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];

    const playerId = socket.data.playerId;
    if (!room || !getSocketPlayer(socket, room)) return;

    socket.leave(roomCode);
    removePlayerFromRoom(
      room,
      playerId,
      "O dono da sala saiu. A sala foi encerrada.",
    );
  });

  socket.on("update_game_mode", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || !getSocketPlayer(socket, room)) return;
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode escolher o modo de jogo.",
      );
      return;
    }
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "O modo de jogo só pode ser alterado na sala de espera.",
      );
      return;
    }
    if (data.mode !== undefined) {
      if (!GAME_MODES.has(data.mode)) return;
      const wasTeamMode = room.gameMode === "team";
      room.gameMode = data.mode;
      if (data.mode === "team" && !wasTeamMode) {
        distributeTeams(room, getRacers(room));
      }
      if (data.mode !== "team") {
        getRoomPlayerList(room).forEach((player) => {
          player.team = null;
        });
      }
    }
    if (data.rounds !== undefined) {
      room.collectiveRounds = cleanCollectiveRounds(
        data.rounds,
        room.collectiveRounds,
      );
    }
    io.to(roomCode).emit("game_mode_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("submit_word", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);
    if (!room || !player || room.status !== "collective" || !room.collective) {
      return;
    }
    const collective = room.collective;
    if (collective.turnOrder[collective.turnIndex] !== player.id) {
      socket.emit("error_message", "Ainda não é a sua vez.");
      return;
    }
    const { word, error } = cleanCollectiveWord(data.word);
    if (error) {
      socket.emit("error_message", error);
      return;
    }
    collective.words.push({
      playerId: player.id,
      name: player.name,
      color: player.color,
      word,
    });
    advanceCollectiveTurn(room);
  });

  socket.on("skip_turn", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || !getSocketPlayer(socket, room)) return;
    if (room.hostId !== socket.data.playerId) {
      socket.emit("error_message", "Somente o dono da sala pode pular a vez.");
      return;
    }
    advanceCollectiveTurn(room);
  });

  const getTeamEditableRoom = (data) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || !getSocketPlayer(socket, room)) return null;
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode montar as equipes.",
      );
      return null;
    }
    if (room.status !== "waiting" || room.gameMode !== "team") {
      socket.emit(
        "error_message",
        "As equipes só podem ser alteradas na sala de espera do Modo em Equipe.",
      );
      return null;
    }
    return room;
  };

  socket.on("shuffle_teams", (data = {}) => {
    const room = getTeamEditableRoom(data);
    if (!room) return;
    distributeTeams(room, shuffle(getRacers(room)));
    io.to(room.code).emit("teams_updated", { room: getRoomSnapshot(room) });
  });

  socket.on("set_player_team", (data = {}) => {
    const room = getTeamEditableRoom(data);
    if (!room) return;
    const target = room.players[data.playerId];
    if (!target || target.isProjector || target.isSpectator) return;
    if (!TEAM_IDS.includes(data.team)) return;
    target.team = data.team;
    io.to(room.code).emit("teams_updated", { room: getRoomSnapshot(room) });
  });

  const getHostRoom = (data, errorMessage) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || !getSocketPlayer(socket, room)) return null;
    if (room.hostId !== socket.data.playerId) {
      socket.emit("error_message", errorMessage);
      return null;
    }
    return room;
  };

  socket.on("kick_player", (data = {}) => {
    const room = getHostRoom(
      data,
      "Somente o dono da sala pode remover participantes.",
    );
    if (!room) return;
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "Só é possível remover participantes antes da partida começar.",
      );
      return;
    }
    const target = room.players[data.playerId];
    if (!target || target.id === room.hostId) return;

    const targetSocket = target.socketId
      ? io.sockets.sockets.get(target.socketId)
      : null;
    if (targetSocket) {
      targetSocket.emit(
        "player_kicked",
        "Você foi removido da sala pelo organizador.",
      );
      targetSocket.data.playerId = null;
    }
    removePlayerFromRoom(room, target.id, "");
  });

  socket.on("update_room_lock", (data = {}) => {
    const room = getHostRoom(
      data,
      "Somente o dono da sala pode trancar ou destrancar a sala.",
    );
    if (!room || typeof data.locked !== "boolean") return;
    room.isLocked = data.locked;
    io.to(room.code).emit("room_lock_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("update_ghost", (data = {}) => {
    const room = getHostRoom(
      data,
      "Somente o dono da sala pode configurar o Carro Fantasma.",
    );
    if (!room) return;
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "O Carro Fantasma só pode ser configurado na sala de espera.",
      );
      return;
    }
    const ghost = {
      enabled: Boolean(room.ghost?.enabled),
      wpm: room.ghost?.wpm || DEFAULT_GHOST_WPM,
    };
    if (typeof data.enabled === "boolean") ghost.enabled = data.enabled;
    if (data.wpm !== undefined) {
      if (
        !Number.isInteger(data.wpm) ||
        data.wpm < MIN_GHOST_WPM ||
        data.wpm > MAX_GHOST_WPM
      ) {
        socket.emit(
          "error_message",
          `A velocidade do fantasma deve ficar entre ${MIN_GHOST_WPM} e ${MAX_GHOST_WPM} PPM.`,
        );
        return;
      }
      ghost.wpm = data.wpm;
    }
    room.ghost = ghost;
    io.to(room.code).emit("ghost_updated", { room: getRoomSnapshot(room) });
  });

  socket.on("update_race_reactions", (data = {}) => {
    const room = getHostRoom(
      data,
      "Somente o dono da sala pode alterar as reações da corrida.",
    );
    if (!room || typeof data.enabled !== "boolean") return;
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "As reações da corrida só podem ser alteradas na sala de espera.",
      );
      return;
    }
    room.raceReactionsEnabled = data.enabled;
    io.to(room.code).emit("race_reactions_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("send_reaction", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);
    if (!room || !player || !canSendReaction(room, player)) return;
    if (!REACTION_EMOJIS.has(data.emoji)) return;

    const now = Date.now();
    if (now - player.lastReactionAt < REACTION_MIN_INTERVAL_MS) return;
    const refilled = Math.floor((now - player.lastReactionAt) / REACTION_REFILL_MS);
    player.reactionTokens = Math.min(
      REACTION_BURST,
      player.reactionTokens + refilled,
    );
    if (player.reactionTokens < 1) return;
    player.reactionTokens -= 1;
    player.lastReactionAt = now;

    io.to(room.code).emit("room_reaction", {
      roomCode: room.code,
      id: `${player.id}-${now}`,
      emoji: data.emoji,
      playerId: player.id,
      name: player.name,
      color: player.color,
    });
  });

  socket.on("update_host_mode", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    const player = getSocketPlayer(socket, room);
    if (!room || !player) return;
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode escolher o modo de participação.",
      );
      return;
    }
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "O modo de participação só pode ser alterado na sala de espera.",
      );
      return;
    }
    if (data.mode !== "player" && data.mode !== "projector") return;

    player.isProjector = data.mode === "projector";
    assignMissingTeams(room);
    io.to(roomCode).emit("host_mode_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("update_room_difficulty", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || room.status !== "waiting") return;
    if (room.hostId !== socket.data.playerId || !getSocketPlayer(socket, room))
      return;
    const difficultyOptions = [
      "Infantil",
      "Iniciante",
      "Intermediário",
      "Programador",
    ];
    if (!difficultyOptions.includes(data.difficulty)) return;
    room.difficulty = data.difficulty;
    if (typeof data.targetText === "string") {
      room.targetText = cleanTargetText(data.targetText, room.targetText);
    }
    room.isCustomText = false;
    io.to(roomCode).emit("room_difficulty_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("update_room_text", (data = {}) => {
    const roomCode = String(data.roomCode || "")
      .trim()
      .toUpperCase();
    const room = rooms[roomCode];
    if (!room || !getSocketPlayer(socket, room)) return;
    if (room.hostId !== socket.data.playerId) {
      socket.emit(
        "error_message",
        "Somente o dono da sala pode alterar o texto da partida.",
      );
      return;
    }
    if (room.status !== "waiting") {
      socket.emit(
        "error_message",
        "O texto só pode ser alterado na sala de espera.",
      );
      return;
    }

    const text = cleanTargetText(data.targetText, "");
    if (text.length < MIN_CUSTOM_TEXT_LENGTH) {
      socket.emit(
        "error_message",
        `O texto precisa ter pelo menos ${MIN_CUSTOM_TEXT_LENGTH} caracteres.`,
      );
      return;
    }
    room.targetText = text;
    room.isCustomText = true;
    room.difficulty = "Customizado";

    io.to(roomCode).emit("room_text_updated", {
      room: getRoomSnapshot(room),
    });
  });

  socket.on("disconnect", () => {
    console.log(`Client disconnected: ${socket.id}`);
    const playerId = socket.data.playerId;
    if (!playerId) return;
    const room = findPlayerRoom(playerId);
    if (!room || room.players[playerId].socketId !== socket.id) return;

    const graceMs =
      room.status === "waiting"
        ? RECONNECT_GRACE_WAITING_MS
        : RECONNECT_GRACE_RACING_MS;

    clearDisconnectTimer(playerId);
    disconnectTimers.set(
      playerId,
      setTimeout(() => {
        disconnectTimers.delete(playerId);
        const currentRoom = rooms[room.code];
        const player = currentRoom?.players[playerId];
        if (!player || player.socketId !== socket.id) return;
        removePlayerFromRoom(
          currentRoom,
          playerId,
          "O dono da sala desconectou. A sala foi encerrada.",
        );
      }, graceMs),
    );
  });
});

const PORT = process.env.PORT || 4000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(
    isLoadTestEnabled()
      ? "Modo de teste de carga: habilitado (LOAD_TEST_TOKEN configurado)"
      : "Modo de teste de carga: desabilitado",
  );
});
