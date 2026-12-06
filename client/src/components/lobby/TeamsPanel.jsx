import { TEAMS, TEAM_IDS } from "../../utils/teams.js";

export default function TeamsPanel({
  room,
  isHost,
  playerId,
  onShuffleTeams,
  onSetPlayerTeam,
  embedded = false,
}) {
  const players = Object.values(room.players || {});
  const racers = players.filter(
    (player) => !player.isProjector && !player.isSpectator,
  );
  const hostIsProjector = Boolean(room.players?.[room.hostId]?.isProjector);
  const hasEmptyTeam = TEAM_IDS.some(
    (teamId) => !racers.some((player) => player.team === teamId),
  );

  return (
    <section
      className={embedded ? "" : "theme-card rounded-2xl border p-6 shadow-sm sm:px-7"}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold sm:text-lg">Equipes</h2>
        {isHost && (
          <button
            type="button"
            onClick={onShuffleTeams}
            disabled={racers.length < 2}
            className="theme-elevated inline-flex items-center gap-2 rounded-full border border-[var(--theme-border)] px-4 py-2 text-sm font-bold transition hover:border-[#FF6B2B] disabled:opacity-50"
          >
            Embaralhar times
          </button>
        )}
      </header>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {TEAM_IDS.map((teamId) => {
          const team = TEAMS[teamId];
          const otherTeam = TEAMS[TEAM_IDS.find((id) => id !== teamId)];
          const members = racers.filter((player) => player.team === teamId);
          return (
            <div
              key={teamId}
              className={`rounded-2xl border-2 ${team.borderClass} p-4`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-sm font-extrabold ${team.softClass}`}
                >
                  {team.name}
                </span>
                <span className="theme-secondary text-sm font-semibold">
                  {members.length}{" "}
                  {members.length === 1 ? "jogador" : "jogadores"}
                </span>
              </div>
              {members.length > 0 ? (
                <ul className="mt-3 space-y-1.5">
                  {members.map((player) => (
                    <li
                      key={player.id}
                      className="theme-elevated flex items-center gap-2.5 rounded-xl px-3 py-2"
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: player.color || team.color }}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                        {player.name}
                        {player.id === playerId ? " (você)" : ""}
                      </span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onSetPlayerTeam?.(player.id, otherTeam.id)}
                          className="rounded-lg border border-[var(--theme-border)] bg-[var(--theme-card)] px-2.5 py-1 text-xs font-bold transition hover:border-[var(--theme-text)]"
                          aria-label={`Mover ${player.name} para o ${otherTeam.name}`}
                          title={`Mover para o ${otherTeam.name}`}
                        >
                          Trocar de time
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="theme-secondary mt-3 text-sm">
                  Nenhum jogador neste time ainda.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {hasEmptyTeam && (
        <p className="mt-4 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
          Cada equipe precisa de pelo menos 1 jogador para a largada.
        </p>
      )}
      {hostIsProjector && (
        <p className="theme-secondary mt-3 text-sm">
          O dono da sala está no modo projetor e fica fora das equipes.
        </p>
      )}
    </section>
  );
}
