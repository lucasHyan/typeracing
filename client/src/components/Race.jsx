import { useEffect, useRef, useState } from "react";
import RaceTrack from "./RaceTrack";
import TypingArea from "./TypingArea";
import { shakeElement } from "./animations";
import {
  calculateProgress,
  calculateWpm,
  getInputUpdate,
  keepsLockedPrefix,
} from "./typingUtils";
import socket from "../services/socket";
import { playSound, stopSound } from "../services/sound.js";
import { getPlayerId } from "../utils/playerIdentity.js";
import AppHeader from "./AppHeader.jsx";
import LiveReactions from "./lobby/LiveReactions.jsx";
import { TEAMS, getTeamStandings } from "../utils/teams.js";

export default function Race({
  room,
  race,
  countdownSeconds = null,
  onLeaveRoom,
  theme = "light",
  onToggleTheme,
}) {
  const targetText = race?.targetText || room.targetText || "";
  const raceStartTime = race?.startTime || null;
  const ghost = room.ghost?.enabled
    ? {
        wpm: room.ghost.wpm,
        startTime: countdownSeconds === null ? raceStartTime : null,
        textLength: targetText.length,
      }
    : null;
  const playerId = getPlayerId();
  const [userInput, setUserInput] = useState("");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [finalWpm, setFinalWpm] = useState(null);
  const [errorCount, setErrorCount] = useState(0);
  const [clockTick, setClockTick] = useState(Date.now());
  const [startTime, setStartTime] = useState(raceStartTime);
  const screenRef = useRef(null);
  const errorCountRef = useRef(0);
  const missedKeysRef = useRef({});
  const isHost = room.hostId === playerId;

  useEffect(() => {
    setUserInput("");
    setIsFinished(false);
    setStartTime(raceStartTime);
    setFinalWpm(null);
    setElapsedMs(0);
    setErrorCount(0);
    setClockTick(Date.now());
    errorCountRef.current = 0;
    missedKeysRef.current = {};
  }, [targetText, raceStartTime, room?.status]);

  useEffect(() => {
    if (!startTime || isFinished) return undefined;
    const updateElapsedTime = () =>
      setElapsedMs(Math.max(0, Date.now() - startTime));
    updateElapsedTime();
    const intervalId = setInterval(updateElapsedTime, 100);
    return () => clearInterval(intervalId);
  }, [startTime, isFinished]);

  useEffect(() => {
    if (!room.raceEndAt) return undefined;
    const intervalId = setInterval(() => setClockTick(Date.now()), 100);
    return () => clearInterval(intervalId);
  }, [room.raceEndAt]);

  const lastCueRef = useRef(null);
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

  const handleInputChange = (event) => {
    if (isFinished || countdownSeconds !== null || !startTime) return;
    if (!keepsLockedPrefix(targetText, userInput, event.target.value)) return;

    const inputType = event.nativeEvent?.inputType || "";
    const isComposition =
      inputType === "insertCompositionText" &&
      event.target.value.length - userInput.length <= 3;
    const isAutoIndent =
      inputType === "insertAutoIndent" &&
      event.target.value.startsWith(userInput) &&
      /^ +$/.test(event.target.value.slice(userInput.length));
    const isPasteLike =
      !isAutoIndent &&
      !isComposition &&
      (inputType === "insertFromPaste" ||
        inputType === "insertFromDrop" ||
        inputType === "insertFromPasteAsQuotation" ||
        event.target.value.length - userInput.length > 1);
    if (isPasteLike) {
      shakeElement(screenRef.current);
      return;
    }

    const { input: nextInput, shouldShake } = getInputUpdate(
      targetText,
      userInput,
      event.target.value,
    );
    if (shouldShake) shakeElement(screenRef.current);
    setUserInput(nextInput);

    let newErrors = 0;
    const maximumLength = Math.max(userInput.length, nextInput.length);
    for (let index = 0; index < maximumLength; index += 1) {
      if (
        userInput[index] !== nextInput[index] &&
        nextInput[index] !== undefined &&
        nextInput[index] !== targetText[index]
      ) {
        newErrors += 1;
        const expectedKey = targetText[index];
        if (expectedKey !== undefined) {
          missedKeysRef.current = {
            ...missedKeysRef.current,
            [expectedKey]: (missedKeysRef.current[expectedKey] || 0) + 1,
          };
        }
      }
    }
    if (newErrors > 0) playSound("typingError");
    const nextErrorCount = errorCountRef.current + newErrors;
    errorCountRef.current = nextErrorCount;
    setErrorCount(nextErrorCount);

    const nextElapsedMs = Math.max(1, Date.now() - startTime);
    const nextWpm = calculateWpm(nextInput.length, nextElapsedMs);
    const finished = nextInput === targetText;

    socket.emit("send_progress", {
      roomCode: race.roomCode || room.code,
      input: nextInput,
      wpm: nextWpm,
      errors: nextErrorCount,
      missedKeys: missedKeysRef.current,
    });

    if (finished) {
      playSound("finished");
      setElapsedMs(nextElapsedMs);
      setFinalWpm(nextWpm);
      setIsFinished(true);
    }
  };

  const handleLeaveRace = () => {
    const isWatching = Boolean(room.players?.[playerId]?.isSpectator);
    const message = isHost
      ? "Você é o dono da sala: sair agora encerra a corrida para todos. Deseja sair?"
      : isWatching
        ? "Deseja sair da sala?"
        : "Deseja sair da corrida? Seu progresso será perdido.";
    if (window.confirm(message)) onLeaveRoom?.();
  };

  const progress = calculateProgress(userInput.length, targetText.length);
  const wpm = finalWpm ?? calculateWpm(userInput.length, elapsedMs);
  const allPlayers = Object.values(room.players || {});
  const players = allPlayers.filter(
    (player) => !player.isSpectator && !player.isProjector,
  );
  const spectatorCount = allPlayers.filter(
    (player) => player.isSpectator,
  ).length;
  const isProjector = Boolean(room.players?.[playerId]?.isProjector);
  const isSpectator = Boolean(room.players?.[playerId]?.isSpectator);
  const raceReactionsEnabled = room.raceReactionsEnabled !== false;
  const canReact =
    raceReactionsEnabled &&
    countdownSeconds === null &&
    (isFinished ||
      isSpectator ||
      isProjector ||
      Boolean(room.players?.[playerId]?.isFinished));
  const isCollectiveRace = room.gameMode === "collective";
  const isCodeText =
    !isCollectiveRace &&
    (room.difficulty === "Programador" || targetText.includes("\n"));
  const isTeamMode = room.gameMode === "team";
  const myTeam = room.players?.[playerId]?.team || null;
  const teamStandings = isTeamMode ? getTeamStandings(players) : [];
  const teamLanes = teamStandings.map((team) => ({
    id: `team-${team.id}`,
    name: `${team.name} (${team.members.length})`,
    color: team.color,
    progress: team.averageProgress,
  }));
  const ranking = [...players].sort(
    (first, second) => (second.progress || 0) - (first.progress || 0),
  );
  const remainingSeconds = room.raceEndAt
    ? Math.max(0, Math.ceil((room.raceEndAt - clockTick) / 1000))
    : null;
  const timeWarningRef = useRef(null);
  const timeWarningPlayedRef = useRef(false);
  const finishTimerStarted = Boolean(room.raceEndAt);
  useEffect(() => {
    if (!finishTimerStarted || timeWarningPlayedRef.current) return;
    timeWarningPlayedRef.current = true;
    timeWarningRef.current = playSound("timeWarning", { isHost });
  }, [finishTimerStarted, isHost]);
  useEffect(
    () => () => {
      stopSound(timeWarningRef.current);
      timeWarningRef.current = null;
    },
    [],
  );
  const trackRef = useRef(null);
  const [isTrackFullscreen, setIsTrackFullscreen] = useState(false);
  const canUseFullscreen =
    typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  useEffect(() => {
    const handleFullscreenChange = () =>
      setIsTrackFullscreen(document.fullscreenElement === trackRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);
  const toggleTrackFullscreen = () => {
    playSound("toggle");
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
      return;
    }
    trackRef.current?.requestFullscreen?.().catch(() => {});
  };
  const handleAddTime = () => {
    playSound("timeAdded", { isHost });
    socket.emit("add_race_time", {
      roomCode: race.roomCode || room.code,
    });
  };
  const isTimeRunningOut = remainingSeconds !== null && remainingSeconds <= 5;

  const totalSeconds = Math.floor(elapsedMs / 1000);
  const elapsedTime = `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;

  const renderRankingCard = (large) => (
    <section
      className={`theme-card flex-1 rounded-2xl border shadow-sm ${large ? "p-5" : "p-3"}`}
    >
      <h2
        className={`px-2 pb-2 pt-2 font-extrabold ${large ? "text-2xl" : "text-lg"}`}
      >
        Ranking ao Vivo
      </h2>
      {isTeamMode && (
        <div className="mb-3 space-y-2 px-2">
          {[...teamStandings]
            .sort((first, second) => second.averageProgress - first.averageProgress)
            .map((team) => (
              <div key={team.id}>
                <div
                  className={`flex items-center justify-between font-bold ${large ? "text-lg" : "text-sm"}`}
                >
                  <span>
                    {team.name}
                    {team.id === myTeam ? " · seu time" : ""}
                  </span>
                  <span className="tabular-nums">{team.averageProgress}%</span>
                </div>
                <div
                  className={`mt-1 overflow-hidden rounded-full bg-[var(--theme-elevated)] ${large ? "h-4" : "h-2.5"}`}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{
                      width: `${team.averageProgress}%`,
                      backgroundColor: team.color,
                    }}
                  />
                </div>
              </div>
            ))}
        </div>
      )}
      <ol className="space-y-1">
        {ranking.map((player, index) => {
          const isCurrent = player.id === playerId;
          return (
            <li
              key={player.id}
              className={`flex items-center rounded-lg px-2.5 ${large ? "py-3 text-xl" : "py-2.5 text-sm"} ${isCurrent ? "bg-[var(--theme-highlight)]" : ""}`}
            >
              <span
                className={`${large ? "w-12" : "w-8"} font-bold tabular-nums ${isCurrent ? "text-[var(--theme-highlight-text)]" : "theme-secondary"}`}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span
                className={`mr-2.5 shrink-0 rounded-full ${large ? "h-4 w-4" : "h-2.5 w-2.5"}`}
                style={{
                  backgroundColor:
                    (isTeamMode && TEAMS[player.team]?.color) ||
                    player.color ||
                    "#2563eb",
                }}
                title={isTeamMode ? TEAMS[player.team]?.name : undefined}
              />
              <span
                className={`min-w-0 flex-1 truncate ${isCurrent ? "font-extrabold" : "font-medium"}`}
              >
                {player.name}
              </span>
              <strong className="tabular-nums">
                {player.progress || 0}%
              </strong>
            </li>
          );
        })}
      </ol>
      {!large && remainingSeconds !== null && (
        <div className="theme-elevated mt-3 flex items-center justify-between rounded-lg px-3 py-2">
          <span className="theme-secondary text-sm font-bold">
            Encerrando em {remainingSeconds}s
          </span>
          {isHost && (
            <button
              type="button"
              onClick={handleAddTime}
              className="cursor-pointer rounded-lg bg-[#FF6B2B] px-3 py-2 text-xs font-bold text-white"
            >
              +10s
            </button>
          )}
        </div>
      )}
    </section>
  );

  return (
    <main
      ref={screenRef}
      translate="no"
      className={`notranslate theme-main min-h-screen px-4 pt-3 sm:px-6 ${canReact ? "pb-28" : "pb-8"}`}
    >
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLeave={handleLeaveRace}
        onHome={handleLeaveRace}
      />

      <div
        className={`mx-auto mt-6 flex flex-col gap-6 ${isProjector ? "max-w-[1200px]" : "max-w-[960px]"}`}
      >
        <section
          ref={trackRef}
          className="race-track-card theme-card relative rounded-2xl border p-5 shadow-sm sm:p-6"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h1
              className={`font-extrabold ${isTrackFullscreen ? "text-4xl" : "text-xl sm:text-2xl"}`}
            >
              {isTeamMode ? "Corrida em Equipe!" : "A corrida está valendo!"}
            </h1>
            <div className="flex items-center gap-2">
              {isProjector && remainingSeconds !== null && (
                <span
                  className={`rounded-full px-4 py-1.5 font-black tabular-nums ${isTrackFullscreen ? "text-3xl" : "text-lg"} ${
                    isTimeRunningOut
                      ? "animate-pulse bg-[#DC2626] text-white"
                      : "bg-[#FF6B2B] text-white"
                  }`}
                >
                  Encerrando em {remainingSeconds}s
                </span>
              )}
              {isHost && isTrackFullscreen && remainingSeconds !== null && (
                <button
                  type="button"
                  onClick={handleAddTime}
                  className="rounded-full border-2 border-[#FF6B2B] bg-[var(--theme-card)] px-5 py-1 text-3xl font-black text-[#C2410C] shadow-sm transition hover:bg-[var(--theme-highlight)] active:scale-95 dark:text-[#FFB48F]"
                >
                  +10s
                </button>
              )}
              {spectatorCount > 0 && (
                <span className="theme-elevated theme-secondary rounded-full px-3 py-1.5 text-xs font-bold">
                  👀 {spectatorCount} assistindo
                </span>
              )}
              <span className="inline-flex items-center gap-2 rounded-full bg-[#DDF7E8] px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-[#15803D] dark:bg-[#163026] dark:text-[#4ADE80]">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                Ao vivo
              </span>
              {isProjector && canUseFullscreen && (
                <button
                  type="button"
                  onClick={toggleTrackFullscreen}
                  className="theme-elevated inline-flex items-center gap-2 rounded-full border border-[var(--theme-border)] px-4 py-1.5 text-sm font-bold transition hover:border-[#FF6B2B]"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {isTrackFullscreen ? (
                      <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                    ) : (
                      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                    )}
                  </svg>
                  {isTrackFullscreen ? "Sair da tela cheia" : "Tela cheia"}
                </button>
              )}
            </div>
          </div>
          {isTeamMode ? (
            <RaceTrack
              players={teamLanes}
              currentPlayerId={myTeam ? `team-${myTeam}` : null}
              currentSuffix=" · seu time"
              showAllLanes
              ghost={ghost}
            />
          ) : (
            <RaceTrack
              players={players}
              currentPlayerId={playerId}
              showAllLanes={isProjector}
              ghost={ghost}
            />
          )}
          {countdownSeconds !== null && countdownSeconds !== undefined && (
            <div
              className="absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-[var(--theme-background)]/50 backdrop-blur-[2px]"
              aria-live="polite"
            >
              <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-white bg-[#FF6B2B] text-5xl font-black text-white shadow-xl">
                {countdownSeconds}
              </span>
            </div>
          )}
        </section>

        <div
          className={`grid grid-cols-1 gap-6 ${isProjector ? "md:grid-cols-[minmax(0,1fr)_320px]" : "md:grid-cols-[minmax(0,1fr)_280px]"}`}
        >
          {isProjector ? (
            renderRankingCard(true)
          ) : isSpectator ? (
            <section className="theme-card flex flex-col rounded-2xl border p-6 shadow-sm sm:p-7">
              <span className="w-fit rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--theme-highlight-text)]">
                👀 Modo espectador
              </span>
              <h2 className="mt-3 text-xl font-extrabold">
                A corrida já estava em andamento
              </h2>
              <p className="theme-secondary mt-1 text-base">
                Acompanhe pela pista e pelo ranking. Quando esta corrida
                terminar, você entra como jogador e participa da próxima.
              </p>
              <p className="theme-secondary mt-5 text-xs font-bold uppercase tracking-widest">
                Texto desta corrida
              </p>
              <pre
                className={`theme-elevated mt-2 whitespace-pre-wrap break-words rounded-xl px-4 py-3 leading-relaxed ${
                  isCodeText ? "font-mono text-base" : "font-sans text-lg"
                }`}
              >
                {targetText}
              </pre>
            </section>
          ) : (
            <TypingArea
              targetText={targetText}
              userInput={userInput}
              onInputChange={handleInputChange}
              isFinished={isFinished || countdownSeconds !== null}
              raceStartTime={raceStartTime}
              difficulty={
                isCollectiveRace
                  ? "Frase da turma"
                  : room.isCustomText
                    ? "Customizado"
                    : room.difficulty || "Intermediário"
              }
              isCode={isCodeText}
              onBlockedAction={() => shakeElement(screenRef.current)}
            />
          )}

          <aside className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
                <strong className="block text-[28px] font-extrabold leading-tight tabular-nums">
                  {isSpectator || isProjector ? players.length : `${wpm} PPM`}
                </strong>
                <span className="theme-secondary mt-1 block text-sm">
                  {isSpectator || isProjector ? "Correndo agora" : "Velocidade"}
                </span>
              </section>
              <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
                <strong className="block text-[28px] font-extrabold leading-tight tabular-nums">
                  {elapsedTime}
                </strong>
                <span className="theme-secondary mt-1 block text-sm">
                  Tempo decorrido
                </span>
              </section>
            </div>

            {isProjector ? (
              <>
                <section className="theme-card rounded-2xl border p-5 shadow-sm">
                  <span className="w-fit rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--theme-highlight-text)]">
                    📽️ Modo projetor
                  </span>
                  <p className="theme-secondary mt-3 text-sm">
                    Você está exibindo a corrida. Os controles da sala continuam
                    disponíveis aqui e no cabeçalho.
                  </p>
                </section>
                {remainingSeconds !== null ? (
                  <section
                    aria-live="polite"
                    className={`rounded-2xl border-2 p-5 text-center shadow-sm ${
                      isTimeRunningOut
                        ? "border-[#DC2626] bg-[#FEE2E2] text-[#991B1B] dark:bg-[#4C1D24] dark:text-[#FCA5A5]"
                        : "border-[#FF6B2B] bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]"
                    }`}
                  >
                    <p className="text-sm font-extrabold uppercase tracking-widest">
                      Encerrando em
                    </p>
                    <p
                      className={`mt-1 text-7xl font-black leading-none tabular-nums ${isTimeRunningOut ? "animate-pulse" : ""}`}
                    >
                      {remainingSeconds}
                      <span className="ml-1 text-3xl">s</span>
                    </p>
                    <button
                      type="button"
                      onClick={handleAddTime}
                      className="mt-4 w-full rounded-xl bg-[#FF6B2B] px-4 py-3 text-lg font-extrabold text-white shadow-sm transition hover:bg-[#E55A1F]"
                    >
                      +10 segundos
                    </button>
                  </section>
                ) : (
                  <section className="theme-card rounded-2xl border border-dashed p-5 text-center shadow-sm">
                    <p className="theme-secondary text-sm font-extrabold uppercase tracking-widest">
                      Encerramento
                    </p>
                    <p className="theme-secondary mt-2 text-sm">
                      O timer de 20s começa quando o 1º jogador cruzar a
                      chegada.
                    </p>
                  </section>
                )}
              </>
            ) : (
              renderRankingCard(false)
            )}
          </aside>
        </div>
      </div>
      <LiveReactions
        roomCode={room.code}
        showBar={canReact}
        showLayer={raceReactionsEnabled}
        placement="edges"
      />
    </main>
  );
}
