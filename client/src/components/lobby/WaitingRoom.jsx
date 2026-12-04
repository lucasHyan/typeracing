import { useEffect, useRef } from "react";
import VehicleCustomizer from "./VehicleCustomizer";
import { playSound } from "../../services/sound.js";
import RaceTextPanel from "./RaceTextPanel";
import GameModePanel from "./GameModePanel";
import TeamsPanel from "./TeamsPanel";
import LiveReactions from "./LiveReactions";
import { TEAMS, TEAM_IDS } from "../../utils/teams.js";
import { COLOR_PRESETS } from "./constants";
import AppHeader from "../AppHeader.jsx";
import VehicleAvatar from "../VehicleAvatar.jsx";

export default function WaitingRoom({
  room,
  playerId,
  isConnected,
  onStartRace,
  onCustomizationChange,
  onLeaveRoom,
  onCopyRoomLink,
  roomLinkCopied,
  onDifficultyChange,
  onRoomTextChange,
  onHostModeChange,
  onGameModeChange,
  onShuffleTeams,
  onSetPlayerTeam,
  onKickPlayer,
  onToggleRoomLock,
  onToggleRaceReactions,
  theme = "light",
  onToggleTheme,
}) {
  const players = Object.values(room.players || {});
  const isHost = room.hostId === playerId;
  const isProjectorMode = Boolean(room.players?.[room.hostId]?.isProjector);
  const racerCount = players.filter((player) => !player.isProjector).length;
  const isTeamMode = room.gameMode === "team";
  const hasEmptyTeam =
    isTeamMode &&
    TEAM_IDS.some(
      (teamId) =>
        !players.some(
          (player) => !player.isProjector && player.team === teamId,
        ),
    );
  const hostModes = [
    { value: "player", label: "Participar da corrida" },
    { value: "projector", label: "Apenas projetar" },
  ];

  const previousCountRef = useRef(players.length);
  useEffect(() => {
    const previousCount = previousCountRef.current;
    previousCountRef.current = players.length;
    if (players.length > previousCount) playSound("playerJoined", { isHost });
    else if (players.length < previousCount)
      playSound("playerLeft", { isHost });
  }, [players.length, isHost]);

  return (
    <main className="theme-main min-h-screen px-4 pb-28 pt-3 sm:px-6">
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        isConnected={isConnected}
        onHome={() => {
          const message = isHost
            ? "Você é o dono da sala: sair encerra a sala para todos. Voltar à tela inicial?"
            : "Sair da sala e voltar à tela inicial?";
          if (window.confirm(message)) onLeaveRoom?.();
        }}
      />

      <section className="mx-auto mt-8 w-full max-w-4xl space-y-8 pb-8">
        <header className="text-center">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Sala de espera
          </h1>
          <p className="theme-secondary mt-2 text-base sm:text-lg">
            Todo mundo na pista? Prepare os dedos para a largada.
          </p>
        </header>

        <section className="theme-card grid gap-6 rounded-2xl border p-6 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:px-7">
          <div>
            <p className="theme-secondary text-xs font-bold tracking-[0.16em] sm:text-sm">
              CÓDIGO DA SALA
            </p>
            <p className="mt-1 font-mono text-4xl font-black tracking-[0.12em] sm:text-5xl">
              {room.code}
            </p>
            {room.isLocked && (
              <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-[#FEE2E2] px-3 py-1 text-sm font-bold text-[#991B1B] dark:bg-[#4C1D24] dark:text-[#FCA5A5]">
                🔒 Sala trancada: novos participantes não podem entrar
              </p>
            )}
          </div>
          <div className="w-full space-y-3 sm:w-[350px]">
            <button
              type="button"
              onClick={onCopyRoomLink}
              aria-live="polite"
              className="w-full cursor-pointer rounded-lg bg-[#00A8E8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#0097D1]"
            >
              {roomLinkCopied ? "Link copiado!" : "Copiar Link"}
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onToggleRoomLock}
                aria-pressed={Boolean(room.isLocked)}
                className={`w-full rounded-lg border-2 px-5 py-2.5 text-sm font-bold transition ${
                  room.isLocked
                    ? "border-[#DC2626] bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA] dark:bg-[#4C1D24] dark:text-[#FCA5A5] dark:hover:bg-[#5F2129]"
                    : "border-[var(--theme-border)] bg-[var(--theme-card)] hover:border-[var(--theme-text)]"
                }`}
              >
                {room.isLocked ? "🔓 Destrancar sala" : "🔒 Trancar sala"}
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={onToggleRaceReactions}
                aria-pressed={room.raceReactionsEnabled !== false}
                className="flex w-full items-center justify-between gap-3 rounded-lg border-2 border-[var(--theme-border)] bg-[var(--theme-card)] px-4 py-2.5 text-sm font-bold transition hover:border-[var(--theme-text)]"
              >
                <span>🎉 Reações durante a corrida</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                    room.raceReactionsEnabled !== false
                      ? "bg-[#DCFCE7] text-[#15803D] dark:bg-[#163026] dark:text-[#4ADE80]"
                      : "bg-[var(--theme-elevated)] theme-secondary"
                  }`}
                >
                  {room.raceReactionsEnabled !== false ? "Ligadas" : "Desligadas"}
                </span>
              </button>
            )}
            {isHost && (
              <fieldset>
                <legend className="theme-secondary mb-1.5 text-xs font-bold uppercase tracking-wider">
                  Como você vai participar?
                </legend>
                <div className="theme-elevated grid grid-cols-2 gap-1 rounded-xl p-1">
                  {hostModes.map((mode) => {
                    const isSelected =
                      (mode.value === "projector") === isProjectorMode;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => onHostModeChange?.(mode.value)}
                        aria-pressed={isSelected}
                        className={`rounded-lg border px-2 py-2.5 text-center transition ${
                          isSelected
                            ? "theme-card border-[#FF6B2B] shadow-sm"
                            : "border-transparent hover:bg-[var(--theme-card)]"
                        }`}
                      >
                        <span className="block text-sm font-bold">
                          {mode.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>
        </section>

        <GameModePanel
          room={room}
          isHost={isHost}
          onGameModeChange={onGameModeChange}
        />

        {isTeamMode && (
          <TeamsPanel
            room={room}
            isHost={isHost}
            playerId={playerId}
            onShuffleTeams={onShuffleTeams}
            onSetPlayerTeam={onSetPlayerTeam}
          />
        )}

        {room.gameMode !== "collective" && (
          <RaceTextPanel
            room={room}
            isHost={isHost}
            onDifficultyChange={onDifficultyChange}
            onRoomTextChange={onRoomTextChange}
          />
        )}

        <section>
          <header className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold sm:text-lg">
              Jogadores conectados
            </h2>
            <p className="theme-secondary text-sm font-semibold">
              {players.length}/15 na sala
            </p>
          </header>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {players.map((player) => {
              const isCurrentPlayer = player.id === playerId;
              const isPlayerHost = player.id === room.hostId;

              return (
                <li
                  key={player.id}
                  className={`theme-card relative flex min-h-48 flex-col items-center rounded-2xl px-4 pb-4 pt-4 shadow-sm ${
                    isCurrentPlayer ? "border-2 border-[#FF6B2B]" : "border"
                  }`}
                >
                  {isCurrentPlayer ? (
                    <>
                      {isPlayerHost && (
                        <span className="absolute left-3 top-3 rounded-full bg-[#C2410C] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-white">
                          HOST
                        </span>
                      )}
                      <span className="absolute right-3 top-3 rounded-full bg-[var(--theme-highlight)] px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-[var(--theme-highlight-text)]">
                        VOCÊ
                      </span>
                    </>
                  ) : (
                    <>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onKickPlayer?.(player)}
                          aria-label={`Remover ${player.name} da sala`}
                          title="Remover da sala"
                          className="absolute left-3 top-3 rounded-full border border-[#FCA5A5] bg-[var(--theme-card)] px-2.5 py-1 text-[11px] font-extrabold text-[#B91C1C] transition hover:bg-[#FEE2E2] dark:border-[#7F1D1D] dark:text-[#FCA5A5] dark:hover:bg-[#4C1D24]"
                        >
                          Remover
                        </button>
                      )}
                      <span
                        aria-label="Conectado"
                        className="absolute right-4 top-4 h-2.5 w-2.5 rounded-full bg-[#16A34A] ring-2 ring-[#16A34A]/25"
                      />
                    </>
                  )}
                  <div className="mt-8">
                    <VehicleAvatar
                      emoji={player.emoji}
                      color={player.color || COLOR_PRESETS[0].value}
                      size="lg"
                    />
                  </div>
                  <p className="mt-3 max-w-full truncate text-center text-base font-bold">
                    {player.name}
                  </p>
                  {isTeamMode && TEAMS[player.team] && (
                    <span
                      className={`mt-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${TEAMS[player.team].softClass}`}
                    >
                      {TEAMS[player.team].name}
                    </span>
                  )}
                  {player.isProjector ? (
                    <p className="mt-3 rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-sm font-bold text-[var(--theme-highlight-text)]">
                      Projetando a corrida
                    </p>
                  ) : isCurrentPlayer ? (
                    <div className="w-full [&_button]:cursor-pointer [&_button:disabled]:cursor-not-allowed">
                      <VehicleCustomizer
                        player={player}
                        onChange={onCustomizationChange}
                      />
                    </div>
                  ) : (
                    <p className="theme-secondary mt-3 inline-flex items-center gap-1.5 text-sm font-medium">
                      Conectado
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <div className="flex flex-col items-center gap-4 pt-1">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onStartRace}
                disabled={racerCount === 0 || hasEmptyTeam}
                className="w-full max-w-xs rounded-xl bg-[#FF6B2B] px-8 py-3.5 text-lg font-extrabold text-white transition hover:bg-[#F45A1B] active:scale-[0.99] disabled:opacity-50 disabled:hover:bg-[#FF6B2B]"
              >
                {room.gameMode === "collective"
                  ? "Começar Frase Coletiva"
                  : isTeamMode
                    ? "Iniciar Corrida em Equipe"
                    : "Iniciar Corrida"}
              </button>
              {isProjectorMode && (
                <p className="theme-secondary text-center text-sm font-medium">
                  {racerCount === 0
                    ? "Modo projetor: aguardando jogadores entrarem para correr."
                    : room.gameMode === "collective"
                      ? "Modo projetor: você vai exibir a partida, fora da fila de turnos."
                      : "Modo projetor: você vai exibir a pista e o placar, sem correr."}
                </p>
              )}
            </>
          ) : (
            <p className="theme-secondary text-center text-base font-medium">
              Aguardando o dono da sala iniciar a partida...
            </p>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="theme-secondary cursor-pointer text-base font-medium transition hover:text-[var(--theme-text)]"
          >
            ← Sair da sala
          </button>
        </div>
      </section>
      <LiveReactions roomCode={room.code} />
    </main>
  );
}
