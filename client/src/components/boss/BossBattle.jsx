import { useEffect, useRef, useState } from "react";
import BossArena from "./BossArena.jsx";
import AppHeader from "../AppHeader.jsx";
import LiveReactions from "../lobby/LiveReactions.jsx";
import { shakeElement } from "../animations";
import socket from "../../services/socket";
import { playSound } from "../../services/sound.js";
import { getPlayerId } from "../../utils/playerIdentity.js";
import { BOSS_DURATION_SECONDS, getBossVariant } from "../../utils/boss.js";

const FLOAT_LIFETIME_MS = 900;
const EMPTY_FEED = [];
const EMPTY_DAMAGE = {};
const MAX_FLOATS = 24;

function WordDisplay({ word, input, large }) {
  const letters = [...word];
  const typed = [...input];
  return (
    <p
      aria-hidden="true"
      className={`break-all font-mono font-black tracking-wide ${large ? "text-5xl sm:text-6xl" : "text-4xl sm:text-5xl"}`}
    >
      {letters.map((letter, index) => (
        <span
          key={index}
          className={
            index < typed.length
              ? "typing-correct"
              : index === typed.length
                ? "rounded-sm bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)] underline decoration-[3px] underline-offset-[6px]"
                : "theme-pending"
          }
        >
          {letter}
        </span>
      ))}
    </p>
  );
}

function PartyBoard({ racers, damage, playerId, large }) {
  const totalDamage = racers.reduce(
    (sum, player) => sum + (damage[player.id] || 0),
    0,
  );
  const ranking = [...racers].sort(
    (first, second) =>
      (damage[second.id] || 0) - (damage[first.id] || 0) ||
      first.name.localeCompare(second.name, "pt-BR"),
  );
  const topDamage = Math.max(1, ...ranking.map((player) => damage[player.id] || 0));

  return (
    <section className={`theme-card rounded-2xl border shadow-sm ${large ? "p-5" : "p-4"}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={`font-extrabold ${large ? "text-2xl" : "text-lg"}`}>
          Dano da Party
        </h2>
        <span className="theme-secondary text-sm font-bold tabular-nums">
          {totalDamage} no total
        </span>
      </div>
      <ol className={`mt-3 ${large ? "space-y-3" : "space-y-2"}`}>
        {ranking.map((player, index) => {
          const value = damage[player.id] || 0;
          const isCurrent = player.id === playerId;
          return (
            <li key={player.id}>
              <div
                className={`flex items-center gap-2 ${large ? "text-lg" : "text-sm"}`}
              >
                <span className="theme-secondary w-6 font-bold tabular-nums">
                  {index + 1}º
                </span>
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: player.color || "#2563eb" }}
                />
                <span
                  className={`min-w-0 flex-1 truncate ${isCurrent ? "font-extrabold" : "font-medium"}`}
                >
                  {player.name}
                  {isCurrent ? " (você)" : ""}
                </span>
                <strong className="tabular-nums">{value}</strong>
              </div>
              <div
                className={`ml-8 mt-1 overflow-hidden rounded-full bg-[var(--theme-elevated)] ${large ? "h-2.5" : "h-1.5"}`}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{
                    width: `${(value / topDamage) * 100}%`,
                    backgroundColor: player.color || "#FF6B2B",
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function HitFeed({ feed, large }) {
  return (
    <section className={`theme-card rounded-2xl border shadow-sm ${large ? "p-5" : "p-4"}`}>
      <h2 className={`font-extrabold ${large ? "text-2xl" : "text-lg"}`}>
        Golpes recentes
      </h2>
      {feed.length === 0 ? (
        <p className="theme-secondary mt-2 text-sm">
          Ninguém acertou a Slime ainda. Digitem!
        </p>
      ) : (
        <ul aria-live="polite" className={`mt-3 ${large ? "space-y-2" : "space-y-1.5"}`}>
          {feed.map((hit) => (
            <li
              key={hit.id}
              className={`flex items-center gap-2 rounded-lg bg-[var(--theme-elevated)] px-3 ${large ? "py-2 text-lg" : "py-1.5 text-sm"}`}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: hit.color || "#FF6B2B" }}
              />
              <span className="min-w-0 truncate font-bold">{hit.name}</span>
              <span className="theme-secondary min-w-0 flex-1 truncate font-mono">
                {hit.word}
              </span>
              <strong className="text-[#DC2626] tabular-nums dark:text-[#F87171]">
                -{hit.damage}
              </strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function BossBattle({
  room,
  race,
  countdownSeconds = null,
  onLeaveRoom,
  theme = "light",
  onToggleTheme,
}) {
  const playerId = getPlayerId();
  const isHost = room.hostId === playerId;
  const currentPlayer = room.players?.[playerId];
  const isProjector = Boolean(currentPlayer?.isProjector);
  const isSpectator = Boolean(currentPlayer?.isSpectator);
  const variant = getBossVariant(room);
  const boss = room.boss;
  const raceStartTime = race?.startTime || null;
  const isCountingDown = countdownSeconds !== null;
  const word = room.bossWord || "";
  const isRacer = !isProjector && !isSpectator;
  const racers = Object.values(room.players || {}).filter(
    (player) => !player.isProjector && !player.isSpectator,
  );
  const damage = boss?.damage || EMPTY_DAMAGE;
  const feed = boss?.feed || EMPTY_FEED;

  const [now, setNow] = useState(() => Date.now());
  const [input, setInput] = useState("");
  const [accepted, setAccepted] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [typedChars, setTypedChars] = useState(0);
  const [syncedWordVersion, setSyncedWordVersion] = useState(room.bossWordVersion);
  const [floats, setFloats] = useState([]);
  const [hitCount, setHitCount] = useState(0);
  const inputRef = useRef(null);
  const wordBoxRef = useRef(null);
  const composingRef = useRef(false);
  const errorsRef = useRef(0);
  const missedKeysRef = useRef({});
  const seenHitsRef = useRef(null);
  const lastCueRef = useRef(null);

  const remainingMs = boss
    ? Math.max(0, boss.endsAt - now)
    : BOSS_DURATION_SECONDS * 1000;
  const isActive = Boolean(boss) && !isCountingDown && remainingMs > 0;

  useEffect(() => {
    const intervalId = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (typeof countdownSeconds === "number" && countdownSeconds > 0) {
      const cue = `countdown-${countdownSeconds}`;
      if (lastCueRef.current === cue) return;
      lastCueRef.current = cue;
      playSound("countdownTick", { isHost });
    }
  }, [countdownSeconds, isHost]);

  useEffect(() => {
    if (!raceStartTime || Date.now() - raceStartTime > 2000) return;
    const cue = `start-${raceStartTime}`;
    if (lastCueRef.current === cue) return;
    lastCueRef.current = cue;
    playSound("raceStart", { isHost });
  }, [raceStartTime, isHost]);

  if (syncedWordVersion !== room.bossWordVersion) {
    setSyncedWordVersion(room.bossWordVersion);
    setInput("");
    setAccepted("");
    setIsPending(false);
  }

  useEffect(() => {
    if (isActive && isRacer) inputRef.current?.focus();
  }, [room.bossWordVersion, isActive, isRacer]);

  useEffect(() => {
    if (!boss) return;
    if (seenHitsRef.current === null) {
      seenHitsRef.current = new Set(feed.map((hit) => hit.id));
      return;
    }
    const newHits = feed.filter((hit) => !seenHitsRef.current.has(hit.id));
    if (newHits.length === 0) return;
    newHits.forEach((hit) => seenHitsRef.current.add(hit.id));
    setHitCount((count) => count + 1);
    setFloats((current) =>
      [
        ...current,
        ...newHits.map((hit) => ({
          ...hit,
          left: 30 + Math.random() * 40,
          top: 8 + Math.random() * 30,
        })),
      ].slice(-MAX_FLOATS),
    );
    const ids = new Set(newHits.map((hit) => hit.id));
    setTimeout(
      () => setFloats((current) => current.filter((item) => !ids.has(item.id))),
      FLOAT_LIFETIME_MS,
    );
  }, [boss, feed]);

  const registerMistake = (expectedLetter) => {
    errorsRef.current += 1;
    if (expectedLetter) {
      missedKeysRef.current = {
        ...missedKeysRef.current,
        [expectedLetter]: (missedKeysRef.current[expectedLetter] || 0) + 1,
      };
    }
    playSound("typingError");
    shakeElement(wordBoxRef.current);
  };

  const applyInput = (rawValue, { fromComposition = false, inputType = "" } = {}) => {
    if (!isActive || !isRacer || !word || isPending) {
      setInput(accepted);
      return;
    }
    const value = rawValue.normalize("NFC");
    const addedLength = [...value].length - [...accepted].length;
    const isPasteLike =
      inputType === "insertFromPaste" ||
      inputType === "insertFromDrop" ||
      addedLength > (fromComposition ? 2 : 1);
    if (isPasteLike) {
      setInput(accepted);
      shakeElement(wordBoxRef.current);
      return;
    }

    if (word.startsWith(value)) {
      setAccepted(value);
      setInput(value);
      if (value === word) {
        setTypedChars((count) => count + [...word].length + 1);
        setIsPending(true);
        playSound("bossHit");
        socket.emit("boss_attack", {
          roomCode: room.code,
          word: value,
          errors: errorsRef.current,
          missedKeys: missedKeysRef.current,
        });
      }
      return;
    }

    const wordLetters = [...word];
    const valueLetters = [...value];
    let mismatchIndex = 0;
    while (
      mismatchIndex < valueLetters.length &&
      valueLetters[mismatchIndex] === wordLetters[mismatchIndex]
    ) {
      mismatchIndex += 1;
    }
    registerMistake(wordLetters[mismatchIndex]);
    setInput(accepted);
  };

  const handleChange = (event) => {
    if (composingRef.current) {
      setInput(event.target.value);
      return;
    }
    applyInput(event.target.value, { inputType: event.nativeEvent?.inputType || "" });
  };

  const handleLeave = () => {
    const message = isHost
      ? "Você é o dono da sala: sair agora encerra a batalha para todos. Deseja sair?"
      : "Deseja sair da batalha?";
    if (window.confirm(message)) onLeaveRoom?.();
  };

  const arenaRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canUseFullscreen =
    typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  useEffect(() => {
    const handleFullscreenChange = () =>
      setIsFullscreen(document.fullscreenElement === arenaRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);
  const toggleFullscreen = () => {
    playSound("toggle");
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      return;
    }
    arenaRef.current?.requestFullscreen?.().catch(() => {});
  };

  const elapsedMs = raceStartTime ? Math.max(1, now - raceStartTime) : 0;
  const myDamage = damage[playerId] || 0;
  const myWpm =
    elapsedMs > 0
      ? Math.round(typedChars / 5 / (Math.min(elapsedMs, BOSS_DURATION_SECONDS * 1000) / 60000))
      : 0;
  const canReact =
    room.raceReactionsEnabled !== false &&
    !isCountingDown &&
    (isProjector || isSpectator);

  const arena = (
    <BossArena
      variant={variant}
      hp={boss?.hp}
      maxHp={boss?.maxHp}
      remainingMs={remainingMs}
      countdownSeconds={isCountingDown ? countdownSeconds : null}
      floats={floats}
      hitCount={hitCount}
      large={isProjector}
      spriteSize={isProjector ? (isFullscreen ? 360 : 312) : 192}
      headerActions={
        isProjector && canUseFullscreen ? (
          <button
            type="button"
            onClick={toggleFullscreen}
            className="theme-elevated inline-flex items-center gap-2 rounded-full border border-[var(--theme-border)] px-4 py-2 text-sm font-bold transition hover:border-[#FF6B2B]"
          >
            {isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
          </button>
        ) : null
      }
    />
  );

  return (
    <main
      translate="no"
      className={`notranslate theme-main min-h-screen px-4 pt-3 sm:px-6 ${canReact ? "pb-28" : "pb-8"}`}
    >
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLeave={handleLeave}
        onHome={handleLeave}
      />

      {isProjector ? (
        <div className="mx-auto mt-6 grid max-w-[1280px] gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div
            ref={arenaRef}
            className="race-track-card theme-card rounded-2xl border p-6 shadow-sm"
          >
            {arena}
            {isFullscreen && (
              <div className="mt-6 grid gap-6 md:grid-cols-2">
                <PartyBoard racers={racers} damage={damage} playerId={playerId} large />
                <HitFeed feed={feed.slice(0, 5)} large />
              </div>
            )}
          </div>
          <aside className="flex flex-col gap-6">
            <HitFeed feed={feed} large />
            <PartyBoard racers={racers} damage={damage} playerId={playerId} large />
          </aside>
        </div>
      ) : (
        <div className="mx-auto mt-6 grid max-w-[1040px] gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col gap-6">
            <div className="theme-card rounded-2xl border p-5 shadow-sm sm:p-6">
              {arena}
            </div>

            {isRacer ? (
              <section
                ref={wordBoxRef}
                className="theme-card rounded-2xl border p-5 text-center shadow-sm sm:p-6"
              >
                <p className="theme-secondary text-xs font-extrabold uppercase tracking-widest">
                  {isCountingDown
                    ? "Sua primeira palavra aparece na largada"
                    : !isActive
                      ? "Fim da batalha!"
                      : "Digite para atacar"}
                </p>
                <div className="mt-3 min-h-[64px]">
                  {isActive && word && !isPending ? (
                    <WordDisplay word={word} input={input} />
                  ) : (
                    <p className="theme-secondary font-mono text-4xl font-black sm:text-5xl">
                      {isActive ? "…" : "—"}
                    </p>
                  )}
                </div>
                <label htmlFor="boss-word-input" className="sr-only">
                  {word ? `Digite a palavra ${word}` : "Aguarde a próxima palavra"}
                </label>
                <input
                  id="boss-word-input"
                  ref={inputRef}
                  value={input}
                  onChange={handleChange}
                  onCompositionStart={() => {
                    composingRef.current = true;
                  }}
                  onCompositionEnd={(event) => {
                    composingRef.current = false;
                    applyInput(event.currentTarget.value, { fromComposition: true });
                  }}
                  onPaste={(event) => {
                    event.preventDefault();
                    shakeElement(wordBoxRef.current);
                  }}
                  onDrop={(event) => event.preventDefault()}
                  disabled={!isActive}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={isActive ? "Digite a palavra acima..." : ""}
                  className="theme-input mx-auto mt-4 block w-full max-w-md rounded-xl border-2 px-4 py-3 text-center font-mono text-2xl font-bold outline-none transition focus:border-[#FF6B2B] disabled:opacity-60"
                />
                <p className="theme-secondary mt-3 text-sm">
                  Cada palavra certa tira <strong>1 de HP</strong> da Slime. A
                  próxima chega na hora!
                </p>
              </section>
            ) : (
              <section className="theme-card rounded-2xl border p-5 shadow-sm">
                <span className="w-fit rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--theme-highlight-text)]">
                  👀 Modo espectador
                </span>
                <p className="theme-secondary mt-3 text-base">
                  A batalha já estava em andamento. Acompanhe a Party e entre na
                  próxima!
                </p>
              </section>
            )}
          </div>

          <aside className="flex flex-col gap-4">
            {isRacer && (
              <div className="grid grid-cols-2 gap-4">
                <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
                  <strong className="block text-[28px] font-extrabold leading-tight tabular-nums">
                    {myDamage}
                  </strong>
                  <span className="theme-secondary mt-1 block text-sm">
                    Seu dano
                  </span>
                </section>
                <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
                  <strong className="block text-[28px] font-extrabold leading-tight tabular-nums">
                    {myWpm}
                  </strong>
                  <span className="theme-secondary mt-1 block text-sm">PPM</span>
                </section>
              </div>
            )}
            <PartyBoard racers={racers} damage={damage} playerId={playerId} />
            <HitFeed feed={feed.slice(0, 5)} />
          </aside>
        </div>
      )}

      <LiveReactions
        roomCode={room.code}
        showBar={canReact}
        showLayer={room.raceReactionsEnabled !== false}
        placement="edges"
      />
    </main>
  );
}
