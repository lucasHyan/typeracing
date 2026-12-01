import { useEffect, useRef, useState } from "react";
import socket from "../services/socket";
import { playSound } from "../services/sound.js";
import { getPlayerId } from "../utils/playerIdentity";
import AppHeader from "./AppHeader.jsx";

const MAX_WORD_LENGTH = 24;

function TurnTimer({ secondsLeft, totalSeconds, large }) {
  const ratio = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const isRunningOut = secondsLeft <= 5;
  const size = large ? 132 : 96;
  const stroke = large ? 12 : 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="timer"
      aria-label={`${secondsLeft} segundos restantes`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--theme-elevated)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isRunningOut ? "#DC2626" : "#FF6B2B"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: "stroke-dashoffset 200ms linear" }}
        />
      </svg>
      <span
        className={`absolute font-black tabular-nums ${large ? "text-5xl" : "text-4xl"} ${
          isRunningOut ? "animate-pulse text-[#DC2626] dark:text-[#F87171]" : ""
        }`}
      >
        {secondsLeft}
      </span>
    </div>
  );
}

export default function CollectiveGame({
  room,
  onLeaveRoom,
  theme = "light",
  onToggleTheme,
}) {
  const playerId = getPlayerId();
  const isHost = room.hostId === playerId;
  const currentPlayer = room.players?.[playerId];
  const isProjector = Boolean(currentPlayer?.isProjector);
  const isSpectator = Boolean(currentPlayer?.isSpectator);
  const collective = room.collective;
  const isMyTurn = Boolean(room.collectiveIsMyTurn);
  const previousWords = isMyTurn ? room.collectivePreviousWords || [] : [];
  const wordCount = collective?.wordCount || 0;
  const participants = Object.values(room.players || {})
    .filter((player) => !player.isProjector && !player.isSpectator)
    .sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));

  const [now, setNow] = useState(() => Date.now());
  const [word, setWord] = useState("");
  const inputRef = useRef(null);
  const lastTurnRef = useRef(null);

  useEffect(() => {
    const intervalId = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(intervalId);
  }, []);

  const turnKey = collective?.turnEndsAt
    ? `${collective.round}-${collective.turnNumber}-${collective.turnEndsAt}`
    : null;

  useEffect(() => {
    if (!turnKey || lastTurnRef.current === turnKey) return;
    lastTurnRef.current = turnKey;
    setWord("");
    if (isMyTurn) {
      playSound("yourTurn");
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      playSound("turnChanged", { isHost });
    }
  }, [turnKey, isMyTurn, isHost]);

  const totalSeconds = Math.round((collective?.turnDurationMs || 15000) / 1000);
  const secondsLeft = collective?.turnEndsAt
    ? Math.max(0, Math.ceil((collective.turnEndsAt - now) / 1000))
    : totalSeconds;

  const submitWord = () => {
    const cleanWord = word.trim();
    if (!cleanWord || !isMyTurn) return;
    playSound("confirm");
    socket.emit("submit_word", { roomCode: room.code, word: cleanWord });
    setWord("");
  };

  const handleKeyDown = (event) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      submitWord();
    }
  };

  const handleSkipTurn = () => {
    playSound("timeAdded", { isHost });
    socket.emit("skip_turn", { roomCode: room.code });
  };

  const handleLeave = () => {
    const message = isHost
      ? "Você é o dono da sala: sair agora encerra a partida para todos. Deseja sair?"
      : "Deseja sair da partida?";
    if (window.confirm(message)) onLeaveRoom?.();
  };

  return (
    <main
      translate="no"
      className="notranslate theme-main min-h-screen px-4 pb-10 pt-3 sm:px-6"
    >
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLeave={handleLeave}
        onHome={handleLeave}
      />

      <div
        className={`mx-auto mt-6 flex flex-col gap-6 ${isProjector ? "max-w-[1200px]" : "max-w-[960px]"}`}
      >
        <section className="theme-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-6 py-4 shadow-sm">
          <div>
            <h1 className="text-2xl font-extrabold">Frase Coletiva</h1>
            <p className="theme-secondary mt-0.5 text-sm font-semibold">
              Volta {collective?.round || 1} de {collective?.totalRounds || 1}
              {" · "}
              Vez {collective?.turnNumber || 1} de{" "}
              {collective?.turnsPerRound || participants.length}
              {" · "}
              {wordCount} {wordCount === 1 ? "palavra escrita" : "palavras escritas"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isProjector && (
              <span className="rounded-full bg-[var(--theme-highlight)] px-3 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[var(--theme-highlight-text)]">
                📽️ Modo projetor
              </span>
            )}
            {isHost && (
              <button
                type="button"
                onClick={handleSkipTurn}
                disabled={!collective?.turnEndsAt}
                className="rounded-full border-2 border-[#FF6B2B] bg-[var(--theme-card)] px-4 py-1.5 text-sm font-bold text-[#C2410C] transition hover:bg-[var(--theme-highlight)] disabled:opacity-50 dark:text-[#FFB48F]"
              >
                Pular vez
              </button>
            )}
          </div>
        </section>

        {isSpectator && (
          <p className="rounded-2xl bg-[var(--theme-highlight)] px-5 py-3 text-center text-sm font-bold text-[var(--theme-highlight-text)]">
            👀 Você entrou durante a montagem da frase. Você vai correr com a
            turma assim que ela ficar pronta!
          </p>
        )}

        <div
          className={`grid grid-cols-1 gap-6 ${isProjector ? "md:grid-cols-[minmax(0,1fr)_340px]" : "md:grid-cols-[minmax(0,1fr)_280px]"}`}
        >
          <section
            className={`theme-card flex flex-col items-center gap-6 rounded-2xl border-2 p-6 text-center shadow-sm sm:p-8 ${
              isMyTurn ? "border-[#FF6B2B]" : "border-[var(--theme-border)]"
            }`}
          >
            {isMyTurn ? (
              <>
                <div className="flex w-full flex-wrap items-center justify-center gap-6">
                  <TurnTimer
                    secondsLeft={secondsLeft}
                    totalSeconds={totalSeconds}
                  />
                  <div className="text-left">
                    <p className="text-3xl font-black text-[#C2410C] dark:text-[#FFB48F]">
                      Sua vez! ✍️
                    </p>
                    <p className="theme-secondary mt-1 text-base">
                      Escreva uma palavra para continuar a frase.
                    </p>
                  </div>
                </div>

                <div className="w-full">
                  <p className="theme-secondary text-xs font-bold uppercase tracking-widest">
                    {previousWords.length > 0
                      ? "Últimas palavras da frase"
                      : "Começo da frase"}
                  </p>
                  <p className="theme-elevated mt-2 rounded-xl px-5 py-4 text-3xl font-bold sm:text-4xl">
                    {previousWords.length > 0 ? (
                      <>
                        <span className="theme-secondary">… </span>
                        {previousWords.join(" ")}
                      </>
                    ) : (
                      <span className="theme-secondary text-2xl">
                        Você começa a frase!
                      </span>
                    )}
                  </p>
                </div>

                <form
                  className="flex w-full flex-col gap-3 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitWord();
                  }}
                >
                  <label htmlFor="collective-word" className="sr-only">
                    Sua palavra
                  </label>
                  <input
                    id="collective-word"
                    ref={inputRef}
                    type="text"
                    value={word}
                    onChange={(event) =>
                      setWord(event.target.value.replace(/\s/g, ""))
                    }
                    onKeyDown={handleKeyDown}
                    onPaste={(event) => event.preventDefault()}
                    maxLength={MAX_WORD_LENGTH}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    translate="no"
                    placeholder="Digite uma palavra"
                    className="theme-input min-w-0 flex-1 rounded-xl border-2 border-[#FF6B2B] px-5 py-4 text-2xl font-bold outline-none placeholder:font-normal placeholder:text-[var(--theme-secondary)] focus:ring-4 focus:ring-[#FF6B2B]/20"
                  />
                  <button
                    type="submit"
                    disabled={!word.trim()}
                    className="rounded-xl bg-[#FF6B2B] px-8 py-4 text-xl font-extrabold text-white shadow-sm transition hover:bg-[#E55A1F] disabled:opacity-50"
                  >
                    Enviar
                  </button>
                </form>
                <p className="theme-secondary text-sm">
                  Aperte <strong>Espaço</strong> ou <strong>Enter</strong> para
                  enviar.
                </p>
              </>
            ) : collective?.turnEndsAt ? (
              <>
                <TurnTimer
                  secondsLeft={secondsLeft}
                  totalSeconds={totalSeconds}
                  large={isProjector}
                />
                <div>
                  <p
                    className={`font-black ${isProjector ? "text-5xl" : "text-4xl"}`}
                  >
                    Alguém está escrevendo… 🤫
                  </p>
                  <p className="theme-secondary mt-3 text-base">
                    Ninguém sabe quem escreveu cada palavra. A frase completa
                    vira a corrida, e os autores aparecem no pódio!
                  </p>
                </div>
              </>
            ) : (
              <p className="theme-secondary py-10 text-lg font-semibold">
                Preparando a próxima vez...
              </p>
            )}
          </section>

          <aside className="flex flex-col gap-4">
            <section className="theme-card rounded-2xl border p-4 shadow-sm">
              <h2 className="px-1 pb-2 text-lg font-extrabold">
                Escrevendo a frase
              </h2>
              <ul className="space-y-1">
                {participants.map((player) => (
                  <li
                    key={player.id}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 ${isProjector ? "text-lg" : "text-sm"}`}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: player.color || "#2563eb" }}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {player.name}
                      {player.id === playerId ? " (você)" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>

        <section className="theme-card rounded-2xl border p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold">A frase da turma</h2>
            <p className="theme-secondary text-sm">
              Escondida até a corrida 🤫
            </p>
          </div>
          {wordCount > 0 ? (
            <ol
              className="mt-3 flex flex-wrap gap-2"
              aria-label={`${wordCount} palavras escondidas`}
            >
              {Array.from({ length: wordCount }, (_, index) => (
                <li
                  key={index}
                  className={`theme-elevated rounded-lg border border-[var(--theme-border)] ${isProjector ? "h-10 w-20" : "h-8 w-16"}`}
                />
              ))}
            </ol>
          ) : (
            <p className="theme-secondary mt-3 text-sm">
              Nenhuma palavra ainda. A primeira vez já começou!
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
