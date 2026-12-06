import { useEffect, useRef, useState } from "react";
import VehicleCustomizer from "./VehicleCustomizer";
import { playSound } from "../../services/sound.js";
import RaceTextPanel from "./RaceTextPanel";
import GameModePanel from "./GameModePanel";
import TeamsPanel from "./TeamsPanel";
import LiveReactions from "./LiveReactions";
import { TEAMS, TEAM_IDS } from "../../utils/teams.js";
import { useLargeText } from "../../utils/readingPreferences.js";
import { COLOR_PRESETS } from "./constants";
import AppHeader from "../AppHeader.jsx";
import VehicleAvatar from "../VehicleAvatar.jsx";

const MAX_PLAYERS = 15;
const GAME_MODE_LABELS = {
  classic: "Corrida Clássica",
  collective: "Frase Coletiva",
  team: "Modo em Equipe",
};

function SegmentedControl({ label, options, value, onChange }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-bold">{label}</p>
      <div
        role="group"
        aria-label={label}
        className="theme-elevated grid gap-1 rounded-xl p-1"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => !isSelected && onChange(option.value)}
              aria-pressed={isSelected}
              className={`rounded-lg border px-2 py-2 text-sm font-bold transition ${
                isSelected
                  ? "theme-card border-[#FF6B2B] shadow-sm"
                  : "theme-secondary border-transparent hover:bg-[var(--theme-card)] hover:text-[var(--theme-text)]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SwitchRow({ label, description, checked, onToggle, tone = "default" }) {
  const onColor = tone === "danger" ? "bg-[#DC2626]" : "bg-[#16A34A]";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 rounded-xl px-1 py-2.5 text-left transition hover:bg-[var(--theme-elevated)]"
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold">{label}</span>
        <span className="theme-secondary block text-xs">{description}</span>
      </span>
      <span
        aria-hidden="true"
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${checked ? onColor : "bg-[#CBD5E1] dark:bg-[#3E4C5E]"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`}
        />
      </span>
    </button>
  );
}

function PanelTabs({ tabs, activeTab, onChange, children, label }) {
  return (
    <section className="theme-card relative rounded-2xl border px-5 pb-5 pt-9 shadow-sm sm:px-6">
      <div
        role="tablist"
        aria-label={label}
        className="absolute -top-4 left-4 flex gap-2"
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
              onClick={() => onChange(tab.id)}
              className={`rounded-lg px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest shadow-sm transition ${
                isActive
                  ? "bg-[#1E242B] text-white dark:bg-[#F8FAFC] dark:text-[#14181F]"
                  : "theme-card theme-secondary border hover:text-[var(--theme-text)]"
              }`}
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
      className={`flex items-center gap-3 px-4 py-3 ${isCurrentPlayer ? "bg-[var(--theme-highlight)]" : ""}`}
    >
      <VehicleAvatar
        emoji={player.emoji}
        color={player.color || COLOR_PRESETS[0].value}
        size="sm"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-base font-extrabold">
          {player.name}
          {isCurrentPlayer && (
            <span className="theme-secondary ml-1 text-xs font-bold">(você)</span>
          )}
        </p>
        <div className="mt-0.5 flex flex-wrap gap-1">
          {isPlayerHost && (
            <span className="rounded-full bg-[#C2410C] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-white">
              HOST
            </span>
          )}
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
      </div>
      {canKick && (
        <button
          type="button"
          onClick={() => onKick?.(player)}
          aria-label={`Remover ${player.name} da sala`}
          title="Remover da sala"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#FCA5A5] bg-[var(--theme-card)] text-xs font-black text-[#B91C1C] transition hover:bg-[#FEE2E2] dark:border-[#7F1D1D] dark:text-[#FCA5A5] dark:hover:bg-[#4C1D24]"
        >
          ✕
        </button>
      )}
    </li>
  );
}

function EmptySlotRow({ isLocked }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 opacity-60" aria-hidden="true">
      <span className="grid h-[34px] w-[60px] place-items-center rounded-full border-2 border-dashed border-[var(--theme-border)] text-sm">
        {isLocked ? "🔒" : ""}
      </span>
      <span className="theme-secondary text-base font-semibold">
        {isLocked ? "Sala trancada" : "Vaga livre"}
      </span>
    </li>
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
  const startLabel = isCollective
    ? "Começar Frase Coletiva"
    : isTeamMode
      ? "Iniciar Corrida em Equipe"
      : "Iniciar Corrida";
  const modeSummary = [
    GAME_MODE_LABELS[room.gameMode] || GAME_MODE_LABELS.classic,
    !isCollective && (room.isCustomText ? "Texto personalizado" : room.difficulty),
  ]
    .filter(Boolean)
    .join(" · ");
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

  const statusMessage = !isHost
    ? "Aguardando o organizador iniciar a partida..."
    : hasEmptyTeam
      ? "Cada equipe precisa de pelo menos 1 jogador."
      : racerCount === 0
        ? "Aguardando jogadores entrarem..."
        : isProjectorMode
          ? `${racerCount} ${racerCount === 1 ? "jogador pronto" : "jogadores prontos"}. Você vai projetar a partida.`
          : `${racerCount} ${racerCount === 1 ? "jogador pronto" : "jogadores prontos"}. Quando quiser, é só largar!`;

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

      <div className="mx-auto mt-4 grid w-full max-w-[1120px] gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section
          aria-label="Jogadores na sala"
          className="theme-card order-2 flex flex-col overflow-hidden rounded-2xl border shadow-sm lg:order-none lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start"
        >
          <header className="flex items-center justify-between gap-3 border-b border-[var(--theme-border)] px-4 py-3">
            <h2 className="text-lg font-extrabold">Jogadores</h2>
            <span className="theme-elevated rounded-full px-3 py-1 text-sm font-bold tabular-nums">
              {players.length}/{MAX_PLAYERS}
            </span>
          </header>
          <ul className="max-h-[360px] flex-1 divide-y divide-[var(--theme-border)] overflow-y-auto lg:max-h-[620px]">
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
          <footer className="border-t border-[var(--theme-border)] px-4 py-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="theme-secondary text-sm font-semibold transition hover:text-[var(--theme-text)]"
            >
              ← Sair da sala
            </button>
          </footer>
        </section>

        <section className="theme-card order-1 flex flex-col items-center rounded-2xl border px-6 py-7 text-center shadow-sm lg:order-none lg:col-start-2 lg:row-start-1">
          <h1 className="stage-title text-5xl font-black uppercase sm:text-6xl">
            {isHost && canStart ? "Prontos?" : "Aguardando"}
          </h1>
          <img
            src="/logo.png"
            alt=""
            className="stage-mascot mt-4 h-28 w-28 object-contain sm:h-32 sm:w-32"
          />
          <p className="mt-3 text-lg font-bold">{statusMessage}</p>
          <p className="theme-secondary mt-1 text-sm font-semibold">
            {modeSummary}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <div className="theme-elevated flex items-center gap-3 rounded-xl px-4 py-2">
              <span className="theme-secondary text-xs font-extrabold uppercase tracking-widest">
                Código
              </span>
              <span className="font-mono text-2xl font-black tracking-[0.15em]">
                {room.code}
              </span>
              {room.isLocked && (
                <span className="rounded-full bg-[#FEE2E2] px-2 py-0.5 text-xs font-extrabold text-[#991B1B] dark:bg-[#4C1D24] dark:text-[#FCA5A5]">
                  Trancada
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onCopyRoomLink}
              aria-live="polite"
              className="rounded-xl bg-[#00A8E8] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0097D1]"
            >
              {roomLinkCopied ? "Link copiado!" : "Copiar link de convite"}
            </button>
          </div>

          {isHost && (
            <button
              type="button"
              onClick={onStartRace}
              disabled={!canStart}
              className="mt-5 w-full max-w-sm rounded-xl bg-[#FF6B2B] px-8 py-4 text-xl font-extrabold text-white shadow-sm transition hover:bg-[#F45A1B] active:scale-[0.99] disabled:opacity-50 disabled:hover:bg-[#FF6B2B]"
            >
              {startLabel}
            </button>
          )}
        </section>

        <div className="order-3 min-w-0 pt-4 lg:order-none lg:col-start-2 lg:row-start-2">
          <PanelTabs
            tabs={tabs}
            activeTab={activeTab}
            onChange={setActiveTab}
            label="Configurações da sala de espera"
          >
            {activeTab === "match" && (
              <div className="flex flex-col gap-6 [&>*+*]:border-t [&>*+*]:border-[var(--theme-border)] [&>*+*]:pt-6">
                <GameModePanel
                  room={room}
                  isHost={isHost}
                  onGameModeChange={onGameModeChange}
                  embedded
                />
                {isTeamMode && (
                  <TeamsPanel
                    room={room}
                    isHost={isHost}
                    playerId={playerId}
                    onShuffleTeams={onShuffleTeams}
                    onSetPlayerTeam={onSetPlayerTeam}
                    embedded
                  />
                )}
                {!isCollective && (
                  <RaceTextPanel
                    room={room}
                    isHost={isHost}
                    onDifficultyChange={onDifficultyChange}
                    onRoomTextChange={onRoomTextChange}
                    embedded
                  />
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
                <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div>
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
                  </div>
                  <div>
                    <SegmentedControl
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
                    <p className="theme-secondary mt-1.5 text-xs">
                      Só muda na sua tela. Dá para trocar também durante a
                      corrida.
                    </p>
                  </div>
                </div>
              ))}

            {activeTab === "room" && isHost && (
              <div>
                <SegmentedControl
                  label="Como você vai participar?"
                  value={isProjectorMode ? "projector" : "player"}
                  onChange={(value) => onHostModeChange?.(value)}
                  options={[
                    { value: "player", label: "Participar" },
                    { value: "projector", label: "Apenas projetar" },
                  ]}
                />
                <div className="mt-3 divide-y divide-[var(--theme-border)]">
                  <SwitchRow
                    label="Trancar sala"
                    description="Impede a entrada de novos participantes"
                    checked={Boolean(room.isLocked)}
                    onToggle={onToggleRoomLock}
                    tone="danger"
                  />
                  <SwitchRow
                    label="Reações durante a corrida"
                    description="Emojis nos cantos da tela durante a corrida"
                    checked={raceReactionsEnabled}
                    onToggle={onToggleRaceReactions}
                  />
                </div>
              </div>
            )}
          </PanelTabs>

        </div>
      </div>
      <LiveReactions roomCode={room.code} />
    </main>
  );
}
