import { formatRaceTime } from "../utils/gamePresentation";
import { TEAMS } from "../utils/teams.js";

function TeamStat({ label, value, large }) {
  return (
    <div className="rounded-xl bg-white/80 px-3 py-2 text-center text-[#14181F] dark:bg-[#14181F]/60 dark:text-[#F8FAFC]">
      <p className={`font-black tabular-nums ${large ? "text-2xl" : "text-lg"}`}>
        {value}
      </p>
      <p className="text-[11px] font-bold uppercase tracking-wide opacity-75">
        {label}
      </p>
    </div>
  );
}

export default function TeamResults({ teamResults = [], results = [], playerId }) {
  if (teamResults.length === 0) return null;
  const playersById = Object.fromEntries(
    results.map((player) => [player.id, player]),
  );

  return (
    <section
      aria-label="Resultado das equipes"
      className="fade-up mt-8 grid w-full gap-4 md:grid-cols-[1.4fr_1fr]"
      style={{ "--reveal-delay": "0s" }}
    >
      {teamResults.map((teamResult) => {
        const team = TEAMS[teamResult.team];
        const isWinner = teamResult.isWinner;
        const isMyTeam = teamResult.memberIds.includes(playerId);
        return (
          <article
            key={teamResult.team}
            className={`rounded-3xl border-4 p-5 shadow-sm ${isWinner ? "sm:p-6" : "self-end opacity-95"}`}
            style={{
              borderColor: team.color,
              background: `color-mix(in srgb, ${team.color} ${isWinner ? 22 : 10}%, var(--theme-card))`,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className={`font-black ${isWinner ? "text-3xl sm:text-4xl" : "text-2xl"}`}
              >
                {isWinner ? "🏆 " : ""}
                {team.name}
              </p>
              <span
                className="rounded-full px-3 py-1 text-sm font-extrabold text-white"
                style={{ backgroundColor: team.color }}
              >
                {isWinner ? "Equipe vencedora!" : `${teamResult.place}º lugar`}
              </span>
            </div>
            {isMyTeam && (
              <p className="mt-1 text-sm font-bold opacity-80">Seu time</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <TeamStat
                label="PPM médio"
                value={teamResult.averageWpm}
                large={isWinner}
              />
              <TeamStat
                label="Precisão"
                value={`${teamResult.accuracy.toLocaleString("pt-BR")}%`}
                large={isWinner}
              />
              <TeamStat
                label="Progresso"
                value={`${teamResult.averageProgress}%`}
                large={isWinner}
              />
              <TeamStat
                label="Tempo"
                value={
                  teamResult.completedMs !== null
                    ? formatRaceTime(teamResult.completedMs)
                    : "—"
                }
                large={isWinner}
              />
            </div>

            <ul className="mt-4 flex flex-wrap gap-1.5">
              {teamResult.memberIds.map((memberId) => {
                const member = playersById[memberId];
                if (!member) return null;
                return (
                  <li
                    key={memberId}
                    className={`rounded-full bg-[var(--theme-card)] px-3 py-1 text-sm font-semibold ${memberId === playerId ? "ring-2 ring-[var(--theme-text)]" : ""}`}
                  >
                    {member.name}
                    {memberId === playerId ? " (você)" : ""}
                  </li>
                );
              })}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
