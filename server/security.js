const crypto = require("node:crypto");

const readPositiveInt = (name, fallback) => {
  const value = Number.parseInt(process.env[name] || "", 10);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const limits = {
  maxTotalConnections: readPositiveInt("MAX_TOTAL_CONNECTIONS", 1000),
  maxConnectionsPerIp: readPositiveInt("MAX_CONNECTIONS_PER_IP", 60),
  newConnectionsPerIpPerMinute: readPositiveInt(
    "NEW_CONNECTIONS_PER_IP_PER_MINUTE",
    150,
  ),
  maxRooms: readPositiveInt("MAX_ROOMS", 300),
  maxRoomsPerIp: readPositiveInt("MAX_ROOMS_PER_IP", 15),
  roomCreationsPerIpPerMinute: readPositiveInt(
    "ROOM_CREATIONS_PER_IP_PER_MINUTE",
    20,
  ),
  failedJoinsPerIpPerMinute: readPositiveInt(
    "FAILED_JOINS_PER_IP_PER_MINUTE",
    30,
  ),
  eventBurst: readPositiveInt("SOCKET_EVENT_BURST", 40),
  eventsPerSecond: readPositiveInt("SOCKET_EVENTS_PER_SECOND", 25),
  droppedEventsBeforeDisconnect: readPositiveInt(
    "SOCKET_DROPPED_EVENTS_BEFORE_DISCONNECT",
    150,
  ),
  maxPayloadBytes: readPositiveInt("SOCKET_MAX_PAYLOAD_BYTES", 16 * 1024),
  loadTestMaxConnections: readPositiveInt("LOAD_TEST_MAX_CONNECTIONS", 200),
  failedTokenAttemptsPerIp: 5,
  failedTokenWindowMs: 10 * 60_000,
};

const MIN_LOAD_TEST_TOKEN_LENGTH = 32;
const trustProxy = process.env.TRUST_PROXY === "true";
const trustedProxyHops = readPositiveInt("TRUST_PROXY_HOPS", 1);

class WindowCounter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.entries = new Map();
  }

  current(key) {
    const entry = this.entries.get(key);
    if (!entry || entry.resetAt <= Date.now()) return 0;
    return entry.count;
  }

  isLimited(key) {
    return this.current(key) >= this.limit;
  }

  hit(key) {
    const now = Date.now();
    let entry = this.entries.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + this.windowMs };
      this.entries.set(key, entry);
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }

  sweep() {
    const now = Date.now();
    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) this.entries.delete(key);
    }
  }
}

const newConnectionCounter = new WindowCounter(
  limits.newConnectionsPerIpPerMinute,
  60_000,
);
const roomCreationCounter = new WindowCounter(
  limits.roomCreationsPerIpPerMinute,
  60_000,
);
const failedJoinCounter = new WindowCounter(
  limits.failedJoinsPerIpPerMinute,
  60_000,
);
const failedTokenCounter = new WindowCounter(
  limits.failedTokenAttemptsPerIp,
  limits.failedTokenWindowMs,
);
const activeConnectionsByIp = new Map();
let activeConnections = 0;

setInterval(() => {
  [newConnectionCounter, roomCreationCounter, failedJoinCounter, failedTokenCounter].forEach(
    (counter) => counter.sweep(),
  );
}, 60_000).unref();

function normalizeIp(ip = "") {
  return String(ip).replace(/^::ffff:/, "") || "unknown";
}

function getClientIp(socket) {
  if (trustProxy) {
    const forwarded = socket.handshake.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim()) {
      const chain = forwarded
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
      const clientIp = chain[Math.max(0, chain.length - trustedProxyHops)];
      if (clientIp) return normalizeIp(clientIp);
    }
  }
  return normalizeIp(socket.handshake.address);
}

function hashToken(value) {
  return crypto.createHash("sha256").update(String(value)).digest();
}

const configuredLoadTestToken =
  typeof process.env.LOAD_TEST_TOKEN === "string" &&
  process.env.LOAD_TEST_TOKEN.length >= MIN_LOAD_TEST_TOKEN_LENGTH
    ? hashToken(process.env.LOAD_TEST_TOKEN)
    : null;

function isLoadTestEnabled() {
  return configuredLoadTestToken !== null;
}

function isValidLoadTestToken(token) {
  if (!configuredLoadTestToken || typeof token !== "string" || !token) {
    return false;
  }
  return crypto.timingSafeEqual(hashToken(token), configuredLoadTestToken);
}

function rejectConnection(next, code, message) {
  const error = new Error(message);
  error.data = { code, message };
  next(error);
}

function connectionGuard(socket, next) {
  const ip = getClientIp(socket);
  const loadTestToken = socket.handshake.auth?.loadTestToken;
  let isLoadTest = false;

  if (loadTestToken !== undefined) {
    if (failedTokenCounter.isLimited(ip)) {
      rejectConnection(
        next,
        "load_test_blocked",
        "Muitas tentativas de token inválido. Aguarde alguns minutos.",
      );
      return;
    }
    if (!isValidLoadTestToken(loadTestToken)) {
      failedTokenCounter.hit(ip);
      console.warn(`[security] token de teste de carga inválido de ${ip}`);
      rejectConnection(
        next,
        "load_test_unauthorized",
        isLoadTestEnabled()
          ? "Token de teste de carga inválido."
          : "Testes de carga estão desativados neste servidor.",
      );
      return;
    }
    isLoadTest = true;
  }

  if (activeConnections >= limits.maxTotalConnections) {
    rejectConnection(
      next,
      "server_full",
      "O servidor está lotado no momento. Tente novamente em instantes.",
    );
    return;
  }

  const ipConnections = activeConnectionsByIp.get(ip) || 0;
  const ipLimit = isLoadTest
    ? limits.loadTestMaxConnections
    : limits.maxConnectionsPerIp;
  if (ipConnections >= ipLimit) {
    rejectConnection(
      next,
      "too_many_connections",
      "Muitas conexões a partir desta rede. Feche abas que não estão em uso.",
    );
    return;
  }

  if (!isLoadTest && !newConnectionCounter.hit(ip)) {
    rejectConnection(
      next,
      "connection_rate_limited",
      "Muitas conexões em pouco tempo. Aguarde um minuto.",
    );
    return;
  }

  activeConnections += 1;
  activeConnectionsByIp.set(ip, ipConnections + 1);
  socket.data.clientIp = ip;
  socket.data.isLoadTest = isLoadTest;
  socket.once("disconnect", () => {
    activeConnections = Math.max(0, activeConnections - 1);
    const remaining = (activeConnectionsByIp.get(ip) || 1) - 1;
    if (remaining > 0) activeConnectionsByIp.set(ip, remaining);
    else activeConnectionsByIp.delete(ip);
  });
  next();
}

function createEventGuard(socket) {
  let tokens = limits.eventBurst;
  let lastRefill = Date.now();
  let droppedEvents = 0;
  let droppedWindowStart = Date.now();
  let isClosing = false;

  return ([, payload], next) => {
    if (isClosing) return;
    if (
      payload !== undefined &&
      (payload === null || typeof payload !== "object" || Array.isArray(payload))
    ) {
      return;
    }

    const now = Date.now();
    tokens = Math.min(
      limits.eventBurst,
      tokens + ((now - lastRefill) / 1000) * limits.eventsPerSecond,
    );
    lastRefill = now;

    if (tokens >= 1) {
      tokens -= 1;
      next();
      return;
    }

    if (now - droppedWindowStart > 10_000) {
      droppedEvents = 0;
      droppedWindowStart = now;
    }
    droppedEvents += 1;
    if (droppedEvents >= limits.droppedEventsBeforeDisconnect) {
      isClosing = true;
      console.warn(
        `[security] conexão ${socket.id} (${socket.data.clientIp}) desconectada por flood de eventos`,
      );
      socket.emit(
        "error_message",
        "Muitas ações em pouco tempo. Sua conexão foi encerrada.",
      );
      socket.disconnect(true);
    }
  };
}

function canCreateRoom(ip, rooms) {
  const roomList = Object.values(rooms);
  if (roomList.length >= limits.maxRooms) {
    return "O servidor atingiu o limite de salas. Tente novamente em instantes.";
  }
  const roomsFromIp = roomList.filter((room) => room.creatorIp === ip).length;
  if (roomsFromIp >= limits.maxRoomsPerIp) {
    return "Esta rede já tem muitas salas abertas. Encerre uma sala antes de criar outra.";
  }
  if (!roomCreationCounter.hit(ip)) {
    return "Muitas salas criadas em pouco tempo. Aguarde um minuto.";
  }
  return null;
}

function isJoinBlocked(ip) {
  return failedJoinCounter.isLimited(ip);
}

function recordFailedJoin(ip) {
  failedJoinCounter.hit(ip);
}

function getConnectionStats() {
  return { activeConnections, uniqueIps: activeConnectionsByIp.size };
}

module.exports = {
  limits,
  connectionGuard,
  createEventGuard,
  canCreateRoom,
  isJoinBlocked,
  recordFailedJoin,
  isLoadTestEnabled,
  getConnectionStats,
};
