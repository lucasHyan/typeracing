import { useEffect, useRef, useState } from "react";
import VehicleCustomizer from "./VehicleCustomizer";
import { playSound } from "../../services/sound.js";
import RaceTextPanel from "./RaceTextPanel";
import GameModePanel from "./GameModePanel";
import TeamsPanel from "./TeamsPanel";
import LiveReactions from "./LiveReactions";
import { TEAMS, TEAM_IDS } from "../../utils/teams.js";
import { useLargeText } from "../../utils/readingPreferences.js";
import {
  DEFAULT_GHOST_WPM,
  GHOST_WPM_OPTIONS,
  MAX_GHOST_WPM,
  MIN_GHOST_WPM,
  clampGhostWpm,
} from "../../utils/ghost.js";
import { COLOR_PRESETS } from "./constants";
import AppHeader from "../AppHeader.jsx";
import VehicleAvatar from "../VehicleAvatar.jsx";

const MAX_PLAYERS = 15;

function Switch({ checked, onToggle, label, onColor, children, className = "" }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={className}
      style={onColor ? { "--switch-on": onColor } : undefined}
    >
      {children ?? <span className="sr-only">{label}</span>}
      <span
        aria-hidden="true"
        className="switch-track relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5"
      >
        <span className="switch-thumb inline-block h-5 w-5 rounded-full" />
      </span>
    </button>
  );
}

function SwitchCard({ label, description, checked, onToggle, onColor }) {
  return (
    <Switch
      checked={checked}
      onToggle={onToggle}
      onColor={onColor}
      className="theme-elevated flex w-full items-center justify-between gap-3 rounded-xl p-3 text-left transition hover:opacity-90"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-bold">{label}</span>
        <span className="theme-secondary block text-xs">{description}</span>
      </span>
    </Switch>
  );
}

function PillGroup({ label, options, value, onChange, className = "" }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex flex-wrap items-center gap-1.5 ${className}`}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => !isSelected && onChange(option.value)}
            aria-pressed={isSelected}
            aria-label={option.ariaLabel}
            className="pill-option rounded-full px-3 py-1.5 text-[13px] font-bold tabular-nums"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function FolderTabs({ tabs, activeTab, onChange, children, label }) {
  return (
    <section className="flex flex-col">
      <div
        role="tablist"
        aria-label={label}
        className="flex items-end gap-1.5 pl-3 sm:gap-2 sm:pl-4"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`lobby-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`lobby-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" && event.key !== "ArrowLeft")
                  return;
                const index = tabs.findIndex((item) => item.id === tab.id);
                const step = event.key === "ArrowRight" ? 1 : -1;
                const next = tabs[(index + step + tabs.length) % tabs.length];
                onChange(next.id);
                document.getElementById(`lobby-tab-${next.id}`)?.focus();
              }}
              className="folder-tab shrink-0 whitespace-nowrap rounded-t-2xl px-4 py-2.5 sm:px-5 text-[15px] font-bold"
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`lobby-panel-${activeTab}`}
        aria-labelledby={`lobby-tab-${activeTab}`}
        className="theme-card chunky-card rounded-2xl p-4 sm:p-6"
      >
        {children}
      </div>
    </section>
  );
}

function PlayerRow({ player, isCurrentPlayer, isPlayerHost, canKick, onKick, isTeamMode }) {
  const team = isTeamMode ? TEAMS[player.team] : null;
  return (
    <li
      className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 ${
        isCurrentPlayer
          ? "border-[var(--theme-highlight-border)] bg-[var(--theme-highlight)]"
          : "border-transparent bg-[var(--theme-elevated)]"
      }`}
    >
      <VehicleAvatar
        emoji={player.emoji}
        color={player.color || COLOR_PRESETS[0].value}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold leading-tight">
          {player.name}
          {isCurrentPlayer && (
            <span className="theme-secondary ml-1 text-xs font-bold">(você)</span>
          )}
        </p>
        {(player.isProjector || team) && (
          <div className="mt-0.5 flex flex-wrap gap-1">
            {player.isProjector && (
              <span className="rounded-full bg-[#1E242B] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white dark:bg-[#F8FAFC] dark:text-[#14181F]">
                PROJETANDO
              </span>
            )}
            {team && !player.isProjector && (
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${team.softClass}`}
              >
                {team.name}
              </span>
            )}
          </div>
        )}
      </div>
      {isPlayerHost && (
        <span className="shrink-0 rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
          HOST
        </span>
      )}
      {canKick && (
        <button
          type="button"
          onClick={() => onKick?.(player)}
          aria-label={`Remover ${player.name} da sala`}
          title="Remover da sala"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[var(--theme-border)] bg-[var(--theme-card)] text-xs font-black text-[var(--theme-secondary)] transition hover:border-[#FCA5A5] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:hover:border-[#7F1D1D] dark:hover:bg-[#4C1D24] dark:hover:text-[#FCA5A5]"
        >
          ✕
        </button>
      )}
    </li>
  );
}

function EmptySlotRow({ isLocked }) {
  return (
    <li
      className="flex items-center gap-2.5 rounded-xl border-2 border-dashed border-[var(--theme-border)] px-2.5 py-2 opacity-70"
      aria-hidden="true"
    >
      <span className="theme-secondary grid h-[34px] w-[60px] place-items-center rounded-full bg-[var(--theme-elevated)] text-sm font-bold">
        {isLocked ? "🔒" : "＋"}
      </span>
      <span className="theme-secondary text-[13px] font-semibold">
        {isLocked ? "Sala trancada" : "Vaga aberta"}
      </span>
    </li>
  );
}

function GhostSpeedBar({ wpm, onChange }) {
  const [draft, setDraft] = useState(String(wpm));
  const [syncedWpm, setSyncedWpm] = useState(wpm);
  const [notice, setNotice] = useState("");

  if (syncedWpm !== wpm) {
    setSyncedWpm(wpm);
    setDraft(String(wpm));
  }

  const commit = () => {
    const value = clampGhostWpm(draft);
    if (value === null) {
      setDraft(String(wpm));
      setNotice("Digite um número.");
      return;
    }
    setNotice(
      String(value) !== draft.trim()
        ? `Ajustado para ${value} PPM (entre ${MIN_GHOST_WPM} e ${MAX_GHOST_WPM}).`
        : "",
    );
    setDraft(String(value));
    if (value !== wpm) onChange(value);
  };

  return (
    <div className="flex flex-1 flex-col gap-1.5">
      <div className="theme-elevated flex flex-1 flex-wrap items-center gap-2 rounded-xl p-3">
        <span aria-hidden="true" className="text-xl leading-none">
          ⏱️
        </span>
        <PillGroup
          label={`Velocidade do fantasma: ${wpm} PPM`}
          value={wpm}
          onChange={(value) => {
            setNotice("");
            onChange(value);
          }}
          options={GHOST_WPM_OPTIONS.map((option) => ({
            value: option,
            label: option,
            ariaLabel: `${option} PPM`,
          }))}
        />
        <div className="theme-input inline-flex items-center gap-1 rounded-full border px-2.5 py-1 focus-within:border-[#FF6B2B]">
          <label htmlFor="ghost-wpm" className="sr-only">
            Digite o PPM do fantasma
          </label>
          <input
            id="ghost-wpm"
            type="number"
            inputMode="numeric"
            min={MIN_GHOST_WPM}
            max={MAX_GHOST_WPM}
            step={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
            }}
            className="w-11 bg-transparent p-0 text-center text-[13px] font-bold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="theme-secondary text-[11px] font-bold">PPM</span>
        </div>
      </div>
      <p
        role="status"
        className={`text-xs ${notice ? "font-semibold text-[#B45309] dark:text-[#FCD34D]" : "theme-secondary"}`}
        aria-live="polite"
      >
        <strong className="text-[var(--theme-text)]">
          Velocidade do fantasma: {wpm} PPM.
        </strong>{" "}
        {notice ||
          `Digite de ${MIN_GHOST_WPM} a ${MAX_GHOST_WPM} e aperte Enter.`}
      </p>
    </div>
  );
}

function GhostCarSettings({ ghost, isHost, onGhostChange, isUnavailable = false }) {
  const enabled = Boolean(ghost?.enabled);
  const wpm = ghost?.wpm || DEFAULT_GHOST_WPM;

  if (isUnavailable) {
    return (
      <section className="flex flex-col gap-2" aria-disabled="true">
        <div className="flex items-center justify-between gap-3 opacity-60">
          <h2 className="text-base font-extrabold">
            Carro Fantasma{" "}
            <span aria-hidden="true" className="opacity-70">
              👻
            </span>
          </h2>
          <span className="theme-elevated theme-secondary rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide">
            Indisponível
          </span>
        </div>
        <p className="theme-secondary flex-1 rounded-xl border-2 border-dashed border-[var(--theme-border)] p-3 text-sm">
          Na Batalha contra o Chefão a turma joga junta contra a Slime, então
          o fantasma fica de fora.
          {enabled && " Sua configuração volta nos outros modos."}
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-extrabold">
          Carro Fantasma{" "}
          <span aria-hidden="true" className="opacity-70">
            👻
          </span>
        </h2>
        {isHost ? (
          <Switch
            checked={enabled}
            onToggle={() => onGhostChange?.({ enabled: !enabled })}
            label="Mostrar o Carro Fantasma na pista"
            className="rounded-full"
          />
        ) : (
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${enabled ? "bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]" : "theme-elevated theme-secondary"}`}
          >
            {enabled ? "Ligado" : "Desligado"}
          </span>
        )}
      </div>
      {isHost && enabled ? (
        <GhostSpeedBar
          wpm={wpm}
          onChange={(value) => onGhostChange?.({ wpm: value })}
        />
      ) : (
        <p className="theme-secondary flex-1 rounded-xl border-2 border-dashed border-[var(--theme-border)] p-3 text-sm">
          {enabled ? (
            <>
              <strong className="text-[var(--theme-text)]">
                Carro Fantasma ligado a {wpm} PPM.
              </strong>{" "}
              Ele corre numa raia extra como referência de ritmo e não entra
              no pódio.
            </>
          ) : isHost ? (
            "Um corredor automático em ritmo constante, só como referência. Não ocupa vaga e não entra no pódio."
          ) : (
            "O dono da sala não ligou o fantasma nesta partida."
          )}
        </p>
      )}
    </section>
  );
}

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
  onGhostChange,
  theme = "light",
  onToggleTheme,
}) {
  const players = Object.values(room.players || {});
  const currentPlayer = room.players?.[playerId];
  const isHost = room.hostId === playerId;
  const isProjectorMode = Boolean(room.players?.[room.hostId]?.isProjector);
  const isCurrentProjector = Boolean(currentPlayer?.isProjector);
  const racerCount = players.filter((player) => !player.isProjector).length;
  const isTeamMode = room.gameMode === "team";
  const isCollective = room.gameMode === "collective";
  const raceReactionsEnabled = room.raceReactionsEnabled !== false;
  const [isLargeText, setLargeText] = useLargeText();
  const [activeTab, setActiveTab] = useState(isHost ? "match" : "pilot");
  const hasEmptyTeam =
    isTeamMode &&
    TEAM_IDS.some(
      (teamId) =>
        !players.some(
          (player) => !player.isProjector && player.team === teamId,
        ),
    );
  const canStart = racerCount > 0 && !hasEmptyTeam;
  const isBoss = room.gameMode === "boss";
  const startLabel = isBoss
    ? "Começar Batalha"
    : isCollective
    ? "Começar Frase Coletiva"
    : isTeamMode
      ? "Iniciar Corrida em Equipe"
      : "Iniciar Corrida";
  const emptySlots = Math.max(0, MAX_PLAYERS - players.length);

  const tabs = [
    { id: "match", label: "Partida" },
    { id: "pilot", label: "Seu piloto" },
    ...(isHost ? [{ id: "room", label: "Sala" }] : []),
  ];

  const previousCountRef = useRef(players.length);
  useEffect(() => {
    const previousCount = previousCountRef.current;
    previousCountRef.current = players.length;
    if (players.length > previousCount) playSound("playerJoined", { isHost });
    else if (players.length < previousCount)
      playSound("playerLeft", { isHost });
  }, [players.length, isHost]);

  const readyLabel = `${racerCount} ${racerCount === 1 ? "jogador pronto" : "jogadores prontos"}`;
  const statusMessage = !isHost
    ? "Aguardando o dono da sala iniciar..."
    : hasEmptyTeam
      ? "Cada equipe precisa de 1 jogador"
      : racerCount === 0
        ? "Aguardando jogadores..."
        : isProjectorMode
          ? `${readyLabel} · você vai projetar`
          : readyLabel;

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
      <h1 className="sr-only">Sala de espera {room.code}</h1>

      <div className="mx-auto mt-2 grid w-full max-w-[1120px] items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <aside className="order-2 flex flex-col gap-3 lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <section
            aria-label="Jogadores na sala"
            className="theme-card chunky-card flex flex-col gap-3 rounded-2xl p-4"
          >
            <div className="theme-elevated inline-flex items-center gap-2 self-start rounded-full px-3.5 py-1.5">
              <span aria-hidden="true">👥</span>
              <h2 className="text-[15px] font-bold tabular-nums">
                Jogadores {players.length}/{MAX_PLAYERS}
              </h2>
            </div>
            <ul className="flex max-h-[360px] flex-col gap-2 overflow-y-auto lg:max-h-none">
              {players.map((player) => (
                <PlayerRow
                  key={player.id}
                  player={player}
                  isCurrentPlayer={player.id === playerId}
                  isPlayerHost={player.id === room.hostId}
                  canKick={isHost && player.id !== playerId}
                  onKick={onKickPlayer}
                  isTeamMode={isTeamMode}
                />
              ))}
              {Array.from({ length: emptySlots }, (_, index) => (
                <EmptySlotRow key={`empty-${index}`} isLocked={room.isLocked} />
              ))}
            </ul>
          </section>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="theme-secondary self-start px-2 text-[13px] font-semibold transition hover:text-[var(--theme-text)]"
          >
            ← Sair da sala
          </button>
        </aside>

        <section
          aria-label="Código e largada"
          className="theme-card chunky-card order-1 flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6 lg:order-none lg:col-start-2 lg:row-start-1"
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-col">
              <span className="theme-secondary text-[11px] font-bold uppercase tracking-wider">
                Código da sala
              </span>
              <span className="font-mono text-2xl font-black tracking-[0.2em] tabular-nums">
                {room.code}
              </span>
            </div>
            <button
              type="button"
              onClick={onCopyRoomLink}
              aria-live="polite"
              className="chunky-cyan inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-bold"
            >
              <span aria-hidden="true">🔗</span>
              {roomLinkCopied ? "Link copiado!" : "Copiar link"}
            </button>
            {room.isLocked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-3 py-1 text-[13px] font-extrabold text-[#991B1B] dark:bg-[#4C1D24] dark:text-[#FCA5A5]">
                <span aria-hidden="true">🔒</span>
                Trancada
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <p
              role="status"
              className="theme-elevated inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-bold tabular-nums"
            >
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${
                  isHost && !canStart ? "bg-[#FFB703]" : "bg-[#16A34A]"
                }`}
              />
              {statusMessage}
            </p>
            {isHost && (
              <button
                type="button"
                onClick={onStartRace}
                disabled={!canStart}
                className="chunky-orange inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-base font-extrabold"
              >
                <span aria-hidden="true">▶</span>
                {startLabel}
              </button>
            )}
          </div>
        </section>

        <div className="order-3 min-w-0 lg:order-none lg:col-start-2 lg:row-start-2">
          <FolderTabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
            label="Configurações da sala de espera"
          >
            {activeTab === "match" && (
              <div className="flex flex-col gap-5">
                <div className="grid items-stretch gap-5 md:grid-cols-2">
                  <GameModePanel
                    room={room}
                    isHost={isHost}
                    onGameModeChange={onGameModeChange}
                  />
                  <GhostCarSettings
                    isUnavailable={isBoss}
                    ghost={room.ghost}
                    isHost={isHost}
                    onGhostChange={onGhostChange}
                  />
                </div>
                {isTeamMode && (
                  <div className="border-t border-[var(--theme-border)] pt-5">
                    <TeamsPanel
                      room={room}
                      isHost={isHost}
                      playerId={playerId}
                      onShuffleTeams={onShuffleTeams}
                      onSetPlayerTeam={onSetPlayerTeam}
                    />
                  </div>
                )}
                {!isCollective && (
                  <div className="border-t border-[var(--theme-border)] pt-5">
                    <RaceTextPanel
                      isBossMode={isBoss}
                      room={room}
                      isHost={isHost}
                      onDifficultyChange={onDifficultyChange}
                      onRoomTextChange={onRoomTextChange}
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === "pilot" &&
              (isCurrentProjector ? (
                <p className="theme-secondary text-sm">
                  No modo projetor você não corre. Para escolher seu piloto,
                  selecione <strong>Participar</strong> na aba Sala.
                </p>
              ) : (
                <div className="grid items-start gap-6 md:grid-cols-2">
                  <section className="flex flex-col gap-3">
                    <h2 className="text-base font-extrabold">Veículo &amp; Cor</h2>
                    {currentPlayer && (
                      <div className="flex items-center gap-3">
                        <VehicleAvatar
                          emoji={currentPlayer.emoji}
                          color={currentPlayer.color || COLOR_PRESETS[0].value}
                          size="md"
                        />
                        <p className="min-w-0 truncate text-lg font-extrabold">
                          {currentPlayer.name}
                        </p>
                      </div>
                    )}
                    {currentPlayer && (
                      <VehicleCustomizer
                        player={currentPlayer}
                        onChange={onCustomizationChange}
                      />
                    )}
                  </section>
                  <section className="flex flex-col gap-3">
                    <h2 className="text-base font-extrabold">
                      Acessibilidade &amp; Tema
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <PillGroup
                        label="Tamanho do texto na corrida"
                        value={isLargeText ? "large" : "normal"}
                        onChange={(value) => {
                          playSound("select");
                          setLargeText(value === "large");
                        }}
                        options={[
                          { value: "normal", label: "Aa Normal" },
                          {
                            value: "large",
                            label: <span className="text-base">Aa Grande</span>,
                          },
                        ]}
                      />
                      {onToggleTheme && (
                        <button
                          type="button"
                          onClick={onToggleTheme}
                          aria-label={`Tema ${theme === "dark" ? "escuro" : "claro"}. Trocar para o tema ${theme === "dark" ? "claro" : "escuro"}`}
                          className="pill-option inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold"
                        >
                          <span aria-hidden="true">
                            {theme === "dark" ? "🌙" : "☀️"}
                          </span>
                          {theme === "dark" ? "Escuro" : "Claro"}
                        </button>
                      )}
                    </div>
                    <p className="theme-secondary text-xs">
                      O tamanho do texto só muda na sua tela e dá para trocar
                      também durante a corrida.
                    </p>
                  </section>
                </div>
              ))}

            {activeTab === "room" && isHost && (
              <div className="grid gap-3 md:grid-cols-2">
                <SwitchCard
                  label="Trancar sala"
                  description="Impede a entrada de novos participantes"
                  checked={Boolean(room.isLocked)}
                  onToggle={onToggleRoomLock}
                  onColor="#DC2626"
                />
                <SwitchCard
                  label="Reações durante a corrida"
                  description="Emojis nos cantos da tela durante a corrida"
                  checked={raceReactionsEnabled}
                  onToggle={onToggleRaceReactions}
                />
                <div className="theme-elevated flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                  <span className="text-[15px] font-bold">Você na partida</span>
                  <PillGroup
                    label="Como você vai participar?"
                    value={isProjectorMode ? "projector" : "player"}
                    onChange={(value) => onHostModeChange?.(value)}
                    options={[
                      { value: "player", label: "Participar" },
                      { value: "projector", label: "Apenas projetar" },
                    ]}
                  />
                </div>
                <div className="theme-elevated flex items-center justify-between gap-3 rounded-xl p-3">
                  <span className="text-[15px] font-bold">Limite de jogadores</span>
                  <span className="font-mono text-base font-bold tabular-nums">
                    {MAX_PLAYERS}
                  </span>
                </div>
              </div>
            )}
          </FolderTabs>
        </div>
      </div>
      <LiveReactions roomCode={room.code} />
    </main>
  );
}
