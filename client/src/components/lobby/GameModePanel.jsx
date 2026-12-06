const GAME_MODES = [
  { value: "classic", label: "Corrida Clássica" },
  { value: "collective", label: "Frase Coletiva" },
  { value: "team", label: "Modo em Equipe" },
];
const MIN_ROUNDS = 1;
const MAX_ROUNDS = 5;

export default function GameModePanel({
  room,
  isHost,
  onGameModeChange,
  embedded = false,
}) {
  const gameMode = room.gameMode || "classic";
  const rounds = room.collectiveRounds || 2;
  const isCollective = gameMode === "collective";
  const isTeam = gameMode === "team";

  const changeRounds = (nextRounds) => {
    const value = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, nextRounds));
    if (value !== rounds) onGameModeChange?.({ rounds: value });
  };

  return (
    <section
      className={embedded ? "" : "theme-card rounded-2xl border p-6 shadow-sm sm:px-7"}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold sm:text-lg">Modo de jogo</h2>
        {!isHost && (
          <span className="rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[var(--theme-highlight-text)]">
            {isCollective
              ? `Frase Coletiva · ${rounds} ${rounds === 1 ? "volta" : "voltas"}`
              : isTeam
                ? "Modo em Equipe"
                : "Corrida Clássica"}
          </span>
        )}
      </header>

      {isHost && (
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <fieldset className="min-w-[16rem] flex-1">
            <legend className="sr-only">Modo de jogo</legend>
            <div className="theme-elevated grid grid-cols-1 gap-1 rounded-xl p-1 sm:grid-cols-3">
              {GAME_MODES.map((mode) => {
                const isSelected = mode.value === gameMode;
                return (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() =>
                      !isSelected && onGameModeChange?.({ mode: mode.value })
                    }
                    aria-pressed={isSelected}
                    className={`rounded-lg border px-2 py-2.5 text-sm font-bold transition ${
                      isSelected
                        ? "theme-card border-[#FF6B2B] shadow-sm"
                        : "border-transparent hover:bg-[var(--theme-card)]"
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {isCollective && (
            <div>
              <p
                id="collective-rounds-label"
                className="theme-secondary mb-1.5 text-xs font-bold uppercase tracking-wider"
              >
                Voltas pela turma
              </p>
              <div
                role="group"
                aria-labelledby="collective-rounds-label"
                className="theme-elevated flex items-center gap-1 rounded-xl p-1"
              >
                <button
                  type="button"
                  onClick={() => changeRounds(rounds - 1)}
                  disabled={rounds <= MIN_ROUNDS}
                  aria-label="Menos uma volta"
                  className="h-10 w-10 rounded-lg text-xl font-black transition hover:bg-[var(--theme-card)] disabled:opacity-40"
                >
                  −
                </button>
                <span
                  className="w-10 text-center text-xl font-black tabular-nums"
                  aria-live="polite"
                >
                  {rounds}
                </span>
                <button
                  type="button"
                  onClick={() => changeRounds(rounds + 1)}
                  disabled={rounds >= MAX_ROUNDS}
                  aria-label="Mais uma volta"
                  className="h-10 w-10 rounded-lg text-xl font-black transition hover:bg-[var(--theme-card)] disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {isCollective && (
        <p className="theme-secondary mt-4 text-sm">
          Cada jogador escreve <strong>uma palavra</strong> por vez, com 15s
          por turno, sem ninguém saber quem escreveu. Quem está na vez vê só as
          últimas palavras. No fim, a frase vira a <strong>corrida</strong> da
          turma, e os autores aparecem no pódio!
        </p>
      )}

      {isTeam && (
        <p className="theme-secondary mt-4 text-sm">
          A turma é dividida em <strong>2 equipes</strong>. Cada jogador digita
          o texto normalmente, e o carro do time avança com a{" "}
          <strong>média de progresso</strong> dos integrantes. Vence a equipe
          que cruzar a chegada primeiro!
        </p>
      )}
    </section>
  );
}
