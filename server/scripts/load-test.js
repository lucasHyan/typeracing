#!/usr/bin/env node
const { io } = require("socket.io-client");
const { randomUUID } = require("node:crypto");
const { performance } = require("node:perf_hooks");

const MAX_PLAYERS_PER_ROOM = 15;
const TARGET_TEXT =
  "A programação desenvolve o raciocínio lógico e a resolução de problemas na sala de aula.";

function parseArgs(argv) {
  const options = {
    url: process.env.SERVER_URL || "http://localhost:4000",
    students: 20,
    rooms: 0,
    charsPerSecond: 5,
    typoChance: 0.02,
    timeoutSeconds: 120,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => argv[++index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--url") options.url = next();
    else if (arg === "--students") options.students = Number(next());
    else if (arg === "--rooms") options.rooms = Number(next());
    else if (arg === "--cps") options.charsPerSecond = Number(next());
    else if (arg === "--timeout") options.timeoutSeconds = Number(next());
    else throw new Error(`Opção desconhecida: ${arg}`);
  }
  return options;
}

function printHelp() {
  console.log(`Teste de carga do TypeRacing

Uso:
  LOAD_TEST_TOKEN=<token> npm run load-test -- [opções]

O servidor precisa estar rodando com a mesma variável LOAD_TEST_TOKEN
(mínimo de 32 caracteres). Sem ela, o servidor recusa o teste.

Opções:
  --url <endereço>     Servidor alvo (padrão: SERVER_URL ou http://localhost:4000)
  --students <n>       Quantidade de alunos simulados (padrão: 20)
  --rooms <n>          Quantidade de salas (padrão: automático, até ${MAX_PLAYERS_PER_ROOM - 1} alunos por sala)
  --cps <n>            Caracteres por segundo de cada aluno (padrão: 5)
  --timeout <s>        Tempo máximo do teste em segundos (padrão: 120)
  -h, --help           Mostra esta ajuda`);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const percentile = (values, p) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};
const formatMs = (value) => `${Math.round(value)} ms`;

function waitForEvent(socket, eventName, timeoutMs, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      socket.off("error_message", onError);
      reject(new Error(`Tempo esgotado aguardando "${eventName}"`));
    }, timeoutMs);
    const handler = (data) => {
      if (!predicate(data)) return;
      clearTimeout(timer);
      socket.off(eventName, handler);
      socket.off("error_message", onError);
      resolve(data);
    };
    const onError = (message) => {
      clearTimeout(timer);
      socket.off(eventName, handler);
      socket.off("error_message", onError);
      reject(new Error(String(message)));
    };
    socket.on(eventName, handler);
    socket.on("error_message", onError);
  });
}

async function fetchActiveRooms(url, timeoutMs = 5000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  return Number(body.activeRooms) || 0;
}

function createStats() {
  return {
    activeConnections: 0,
    peakConnections: 0,
    connectLatencies: [],
    joinLatencies: [],
    progressSent: 0,
    progressDelivered: 0,
    progressLost: 0,
    progressLatencies: [],
    serverErrors: new Map(),
    unexpectedDisconnects: 0,
  };
}

function connectClient(options, stats, token) {
  return new Promise((resolve, reject) => {
    const startedAt = performance.now();
    const socket = io(options.url, {
      forceNew: true,
      reconnection: false,
      transports: ["websocket"],
      auth: { loadTestToken: token },
      timeout: 10_000,
    });
    socket.data = { expectedDisconnect: false };
    socket.once("connect", () => {
      stats.connectLatencies.push(performance.now() - startedAt);
      stats.activeConnections += 1;
      stats.peakConnections = Math.max(stats.peakConnections, stats.activeConnections);
      socket.on("disconnect", () => {
        stats.activeConnections -= 1;
        if (!socket.data.expectedDisconnect) stats.unexpectedDisconnects += 1;
      });
      socket.on("error_message", (message) => {
        const key = String(message);
        stats.serverErrors.set(key, (stats.serverErrors.get(key) || 0) + 1);
      });
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      socket.close();
      reject(new Error(error?.data?.message || error.message));
    });
  });
}

async function verifyAuthorization(options, token) {
  const probe = io(options.url, {
    forceNew: true,
    reconnection: false,
    transports: ["websocket"],
    auth: { loadTestToken: token },
    timeout: 10_000,
  });
  try {
    await new Promise((resolve, reject) => {
      probe.once("connect", resolve);
      probe.once("connect_error", (error) =>
        reject(new Error(error?.data?.message || error.message)),
      );
    });
  } finally {
    probe.close();
  }
}

function planRooms(totalStudents, requestedRooms) {
  const maxStudentsPerRoom = MAX_PLAYERS_PER_ROOM - 1;
  const minimumRooms = Math.ceil(totalStudents / maxStudentsPerRoom);
  const roomCount = Math.max(minimumRooms, requestedRooms || 0, 1);
  return Array.from({ length: roomCount }, (_, index) =>
    Math.floor(totalStudents / roomCount) + (index < totalStudents % roomCount ? 1 : 0),
  ).filter((size) => size > 0);
}

function createStudent(socket, roomCode, playerId, options, stats) {
  const pending = [];
  let input = "";
  let errors = 0;
  let finished = false;

  socket.on("update_players", (data) => {
    if (data?.roomCode !== roomCode || !Array.isArray(data.players)) return;
    const self = data.players.find((player) => player.id === playerId);
    if (!self || typeof self.input !== "string") return;
    const index = pending.findIndex((entry) => entry.input === self.input);
    if (index === -1) return;
    const now = performance.now();
    stats.progressLost += index;
    stats.progressDelivered += 1;
    stats.progressLatencies.push(now - pending[index].sentAt);
    pending.splice(0, index + 1);
  });

  const sendProgress = () => {
    stats.progressSent += 1;
    pending.push({ input, sentAt: performance.now() });
    socket.emit("send_progress", { roomCode, input, errors });
  };

  const type = async (text) => {
    const baseDelay = 1000 / options.charsPerSecond;
    while (input !== text) {
      await wait(baseDelay * (0.7 + Math.random() * 0.6));
      if (Math.random() < options.typoChance) {
        input += "#";
        errors += 1;
        sendProgress();
        await wait(baseDelay);
        input = input.slice(0, -1);
        sendProgress();
        continue;
      }
      input = text.slice(0, input.length + 1);
      sendProgress();
    }
    finished = true;
  };

  return {
    type,
    get finished() {
      return finished;
    },
    settle() {
      stats.progressLost += pending.length;
      pending.length = 0;
    },
  };
}

async function runRoom(roomIndex, studentCount, options, stats, token) {
  const host = await connectClient(options, stats, token);
  const hostId = randomUUID();
  host.emit("create_room", {
    playerId: hostId,
    playerName: `Professor Teste ${roomIndex + 1}`,
    targetText: TARGET_TEXT,
    carColor: "#FF6B2B",
  });
  const { roomCode } = await waitForEvent(host, "room_created", 10_000);
  host.emit("update_host_mode", { roomCode, mode: "projector" });
  await waitForEvent(host, "host_mode_updated", 10_000);

  const students = await Promise.all(
    Array.from({ length: studentCount }, async (_, index) => {
      const socket = await connectClient(options, stats, token);
      const playerId = randomUUID();
      const startedAt = performance.now();
      socket.emit("join_room", {
        roomCode,
        playerId,
        playerName: `Aluno ${roomIndex + 1}-${String(index + 1).padStart(2, "0")}`,
        carColor: "#00A8E8",
      });
      await waitForEvent(socket, "joined_successfully", 10_000);
      stats.joinLatencies.push(performance.now() - startedAt);
      return { socket, playerId };
    }),
  );

  return { host, roomCode, students };
}

async function closeAll(rooms) {
  for (const room of rooms) {
    for (const { socket } of room.students) {
      socket.data.expectedDisconnect = true;
      if (socket.connected) socket.emit("leave_room", { roomCode: room.roomCode });
    }
  }
  await wait(300);
  for (const room of rooms) {
    room.host.data.expectedDisconnect = true;
    if (room.host.connected) room.host.emit("leave_room", { roomCode: room.roomCode });
  }
  await wait(300);
  for (const room of rooms) {
    [room.host, ...room.students.map(({ socket }) => socket)].forEach((socket) => {
      socket.data.expectedDisconnect = true;
      socket.close();
    });
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return 0;
  }

  const token = process.env.LOAD_TEST_TOKEN;
  if (!token) {
    console.error("Erro: defina a variável LOAD_TEST_TOKEN para executar o teste de carga.");
    console.error("Use --help para ver as instruções.");
    return 2;
  }
  if (!Number.isInteger(options.students) || options.students < 1) {
    console.error("Erro: --students precisa ser um número inteiro maior que zero.");
    return 2;
  }

  const roomSizes = planRooms(options.students, options.rooms);
  console.log("Teste de carga do TypeRacing");
  console.log(`Servidor: ${options.url}`);
  console.log(
    `Turma simulada: ${options.students} alunos em ${roomSizes.length} sala(s) (${roomSizes.join(" + ")}), donos no modo projetor`,
  );

  let roomsBefore;
  try {
    console.log("Verificando o servidor (pode levar até 1 minuto se ele estiver em repouso)...");
    roomsBefore = await fetchActiveRooms(options.url, 90_000);
  } catch (error) {
    console.error(`Erro: o servidor não respondeu (${error.message}).`);
    return 2;
  }

  try {
    await verifyAuthorization(options, token);
  } catch (error) {
    console.error(`Teste recusado pelo servidor: ${error.message}`);
    return 3;
  }
  console.log("Autorização confirmada pelo servidor.\n");

  const stats = createStats();
  const startedAt = performance.now();
  const rooms = [];
  const failures = [];
  let racesFinished = 0;
  let typists = [];

  const timeout = setTimeout(() => {
    failures.push(`tempo limite de ${options.timeoutSeconds}s atingido`);
  }, options.timeoutSeconds * 1000);

  try {
    console.log("Conectando alunos e entrando nas salas...");
    rooms.push(
      ...(await Promise.all(
        roomSizes.map((size, index) => runRoom(index, size, options, stats, token)),
      )),
    );
    console.log(`${stats.activeConnections} conexões ativas. Iniciando as corridas...`);

    const raceResults = await Promise.all(
      rooms.map(async (room) => {
        const finishedPromise = waitForEvent(
          room.host,
          "race_finished",
          options.timeoutSeconds * 1000,
          (data) => data?.roomCode === room.roomCode,
        );
        const startedPromises = room.students.map(({ socket }) =>
          waitForEvent(socket, "race_started", 15_000),
        );
        room.host.emit("start_race", { roomCode: room.roomCode, targetText: TARGET_TEXT });
        const started = await Promise.all(startedPromises);
        const roomTypists = room.students.map(({ socket, playerId }) =>
          createStudent(socket, room.roomCode, playerId, options, stats),
        );
        typists = typists.concat(roomTypists);
        await Promise.all(
          roomTypists.map((typist, index) => typist.type(started[index].targetText)),
        );
        const result = await finishedPromise;
        racesFinished += 1;
        return result;
      }),
    );
    await wait(500);
    console.log(`Corridas concluídas: ${raceResults.length}/${rooms.length}.\n`);
  } catch (error) {
    failures.push(error.message);
  } finally {
    clearTimeout(timeout);
    typists.forEach((typist) => typist.settle());
    await closeAll(rooms);
  }

  await wait(800);
  let roomsAfter = null;
  try {
    roomsAfter = await fetchActiveRooms(options.url);
  } catch {
    failures.push("não foi possível consultar o servidor após o teste");
  }

  const durationSeconds = (performance.now() - startedAt) / 1000;
  const studentsFinished = typists.filter((typist) => typist.finished).length;
  const deliveryRate = stats.progressSent
    ? (stats.progressDelivered / stats.progressSent) * 100
    : 0;
  const expectedConnections = options.students + roomSizes.length;
  const cleanupOk = roomsAfter === roomsBefore && stats.activeConnections === 0;

  if (stats.peakConnections < expectedConnections) {
    failures.push(`apenas ${stats.peakConnections}/${expectedConnections} conexões simultâneas`);
  }
  if (studentsFinished < options.students) {
    failures.push(`${options.students - studentsFinished} aluno(s) não terminaram a corrida`);
  }
  if (racesFinished < roomSizes.length) {
    failures.push(`${roomSizes.length - racesFinished} corrida(s) não foram finalizadas`);
  }
  if (deliveryRate < 99) {
    failures.push(`taxa de entrega abaixo de 99% (${deliveryRate.toFixed(2)}%)`);
  }
  if (stats.unexpectedDisconnects > 0) {
    failures.push(`${stats.unexpectedDisconnects} desconexão(ões) inesperada(s)`);
  }
  if (!cleanupOk) failures.push("a limpeza das salas/conexões não foi completa");

  const p95 = percentile(stats.progressLatencies, 95);
  const line = "─".repeat(56);
  console.log(line);
  console.log("RESUMO DO TESTE DE CARGA");
  console.log(line);
  console.log(`Duração total ............... ${durationSeconds.toFixed(1)} s`);
  console.log(`Salas ....................... ${roomSizes.length} (${roomSizes.join(" + ")} alunos)`);
  console.log(`Conexões simultâneas (pico) . ${stats.peakConnections}/${expectedConnections}`);
  console.log(
    `Tempo de conexão ............ média ${formatMs(average(stats.connectLatencies))} · máxima ${formatMs(Math.max(0, ...stats.connectLatencies))}`,
  );
  console.log(
    `Entrada na sala ............. média ${formatMs(average(stats.joinLatencies))} · máxima ${formatMs(Math.max(0, ...stats.joinLatencies))}`,
  );
  console.log(`Eventos de progresso ........ ${stats.progressSent} enviados · ${stats.progressDelivered} confirmados · ${stats.progressLost} perdidos`);
  console.log(`Taxa de entrega ............. ${deliveryRate.toFixed(2)}%`);
  console.log(
    `Latência (ida e volta) ...... média ${formatMs(average(stats.progressLatencies))} · p95 ${formatMs(p95)} · máxima ${formatMs(Math.max(0, ...stats.progressLatencies))}`,
  );
  console.log(`Alunos que terminaram ....... ${studentsFinished}/${options.students}`);
  console.log(`Corridas finalizadas ........ ${racesFinished}/${roomSizes.length}`);
  console.log(`Desconexões inesperadas ..... ${stats.unexpectedDisconnects}`);
  if (stats.serverErrors.size > 0) {
    console.log("Mensagens de erro do servidor:");
    for (const [message, count] of stats.serverErrors) console.log(`  · ${message} (${count}x)`);
  }
  console.log(
    `Limpeza ..................... ${cleanupOk ? "OK" : "INCOMPLETA"} (salas ativas antes: ${roomsBefore} · depois: ${roomsAfter ?? "?"} · conexões abertas: ${stats.activeConnections})`,
  );
  console.log(line);
  if (failures.length === 0) {
    console.log("STATUS FINAL: APROVADO ✅");
    if (p95 > 500) console.log(`Atenção: latência p95 alta (${formatMs(p95)}).`);
  } else {
    console.log("STATUS FINAL: REPROVADO ❌");
    failures.forEach((failure) => console.log(`  · ${failure}`));
  }
  console.log(line);
  return failures.length === 0 ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`Erro inesperado: ${error.message}`);
    process.exit(1);
  });
