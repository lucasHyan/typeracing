import BossSprite from "./BossSprite.jsx";
import VehicleAvatar from "../VehicleAvatar.jsx";
import { formatSeconds } from "../../utils/boss.js";

function formatPercent(value) {
  return `${(value || 0).toLocaleString("pt-BR")}%`;
}

export default function BossReport({ bossResult, results, variant, playerId }) {
  const isVictory = bossResult.outcome === "defeated";
  const hpRatio = bossResult.maxHp
    ? bossResult.damageDealt / bossResult.maxHp
    : 0;
  const topDamage = Math.max(1, ...results.map((player) => player.damage || 0));
  const defeatedVariant = isVictory
    ? { ...variant, filter: `${variant.filter === "none" ? "" : variant.filter} grayscale(0.85) brightness(1.1)`.trim() }
    : variant;

  return (
    <div className="flex w-full flex-col gap-6">
      <section
        className={`podium-reveal flex flex-col items-center gap-5 rounded-2xl border-2 p-6 text-center shadow-sm sm:flex-row sm:text-left ${
          isVictory
            ? "border-[#16A34A] bg-[#DCFCE7] text-[#14532D] dark:bg-[#163026] dark:text-[#BBF7D0]"
            : "border-[#FF6B2B] bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]"
        }`}
        style={{ "--reveal-delay": "0.1s" }}
      >
        <div className={isVictory ? "opacity-70" : ""}>
          <BossSprite variant={defeatedVariant} size={120} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold uppercase tracking-widest">
            {isVictory ? "🏆 Vitória da Party" : "⏱ O tempo acabou"}
          </p>
          <h2 className="mt-1 text-3xl font-black leading-tight sm:text-4xl">
            {isVictory
              ? `A Party derrotou a ${variant.name}!`
              : `A ${variant.name} escapou com ${bossResult.hpLeft} de HP.`}
          </h2>
          <p className="mt-2 text-base font-semibold">
            {isVictory
              ? `Faltando ${formatSeconds(bossResult.remainingMs)} no cronômetro.`
              : "Na próxima, todo mundo digitando junto derruba a Slime!"}
          </p>
        </div>
      </section>

      <section
        aria-label="Resultado da Party"
        className="fade-up theme-card rounded-2xl border p-5 shadow-sm sm:p-6"
        style={{ "--reveal-delay": "0.4s" }}
      >
        <h2 className="text-lg font-extrabold">Party</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="theme-elevated rounded-xl px-4 py-3">
            <p className="theme-secondary text-xs font-bold uppercase tracking-wide">
              HP tirado
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">
              {bossResult.damageDealt} / {bossResult.maxHp}
            </p>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--theme-card)]">
              <div
                className="h-full rounded-full bg-[#16A34A]"
                style={{ width: `${Math.min(100, hpRatio * 100)}%` }}
              />
            </div>
          </div>
          <div className="theme-elevated rounded-xl px-4 py-3">
            <p className="theme-secondary text-xs font-bold uppercase tracking-wide">
              Dano total
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">
              {bossResult.damageDealt}
            </p>
            <p className="theme-secondary text-sm">palavras derrotadas</p>
          </div>
          <div className="theme-elevated rounded-xl px-4 py-3">
            <p className="theme-secondary text-xs font-bold uppercase tracking-wide">
              Tempo restante
            </p>
            <p className="mt-1 text-2xl font-black tabular-nums">
              {formatSeconds(bossResult.remainingMs)}
            </p>
            <p className="theme-secondary text-sm">
              de {formatSeconds(bossResult.durationMs)}
            </p>
          </div>
        </div>
      </section>

      <section
        aria-label="Dano por membro da Party"
        className="fade-up theme-card overflow-hidden rounded-2xl border shadow-sm"
        style={{ "--reveal-delay": "0.7s" }}
      >
        <h2 className="px-5 pb-2 pt-4 text-lg font-extrabold">
          Relatório de dano
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="theme-secondary text-xs font-bold uppercase tracking-wide">
              <tr className="border-b border-[var(--theme-border)]">
                <th className="px-5 py-2.5">#</th>
                <th className="px-3 py-2.5">Jogador</th>
                <th className="px-3 py-2.5 text-right">Dano</th>
                <th className="px-3 py-2.5">Contribuição</th>
                <th className="px-3 py-2.5 text-right">PPM</th>
                <th className="px-5 py-2.5 text-right">Precisão</th>
              </tr>
            </thead>
            <tbody>
              {results.map((player, index) => {
                const isCurrent = player.id === playerId;
                return (
                  <tr
                    key={player.id}
                    className={`border-b border-[var(--theme-border)] last:border-b-0 ${isCurrent ? "bg-[var(--theme-highlight)]" : ""}`}
                  >
                    <td className="px-5 py-3 font-extrabold tabular-nums">
                      {index + 1}º
                    </td>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2 font-semibold">
                        <VehicleAvatar
                          emoji={player.emoji}
                          color={player.color || "#2563eb"}
                          size="sm"
                        />
                        <span className="max-w-[180px] truncate">{player.name}</span>
                        {isCurrent && (
                          <span className="text-xs font-bold text-[var(--theme-highlight-text)]">
                            você
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-base font-black tabular-nums">
                      {player.damage || 0}
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-24 overflow-hidden rounded-full bg-[var(--theme-elevated)]">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${((player.damage || 0) / topDamage) * 100}%`,
                              backgroundColor: player.color || "#FF6B2B",
                            }}
                          />
                        </span>
                        <span className="font-bold tabular-nums">
                          {formatPercent(player.contribution)}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-bold tabular-nums">
                      {player.wpm || 0}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {player.charsTyped || player.errors
                        ? formatPercent(player.accuracy)
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
