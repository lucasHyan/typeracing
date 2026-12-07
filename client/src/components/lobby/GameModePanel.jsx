const GAME_MODES = [
  { value: "classic", label: "Corrida Clássica", icon: "🏁" },
  { value: "collective", label: "Frase Coletiva", icon: "🤝" },
  { value: "team", label: "Modo em Equipe", icon: "🛡️" },
  { value: "boss", label: "Batalha contra o Chefão", icon: "👾" },
];
const MIN_ROUNDS = 1;
const MAX_ROUNDS = 5;

export default function GameModePanel({ room, isHost, onGameModeChange }) {
  const gameMode = room.gameMode || "classic";
  const rounds = room.collectiveRounds || 2;
  const isCollective = gameMode === "collective";
  const isTeam = gameMode === "team";

  const changeRounds = (nextRounds) => {
    const value = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, nextRounds));
    if (value !== rounds) onGameModeChange?.({ rounds: value });
  };

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-extrabold">Modo de jogo</h2>
      <div
        role={isHost ? "group" : undefined}
        aria-label="Modo de jogo"
        className="grid flex-1 grid-cols-2 gap-2"
      >
        {GAME_MODES.map((mode) => {
          const isSelected = mode.value === gameMode;
          const content = (
            <>
              <span aria-hidden="true" className="text-2xl leading-none">
                {mode.icon}
              </span>
              <span className="text-[13px] font-bold leading-tight">
                {mode.label}
              </span>
            </>
          );
          const className =
            "mode-card flex flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-3 text-center";
          return isHost ? (
            <button
              key={mode.value}
              type="button"
              onClick={() =>
                !isSelected && onGameModeChange?.({ mode: mode.value })
              }
              aria-pressed={isSelected}
              className={className}
            >
              {content}
            </button>
          ) : (
            <div
              key={mode.value}
              aria-current={isSelected ? "true" : undefined}
              className={`${className} ${isSelected ? "" : "opacity-50"}`}
            >
              {content}
            </div>
          );
        })}
      </div>

      {isCollective && (
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <p
            id="collective-rounds-label"
            className="text-sm font-bold"
          >
            Voltas pela turma
          </p>
          {isHost ? (
            <div
              role="group"
              aria-labelledby="collective-rounds-label"
              className="theme-elevated flex items-center gap-1 rounded-full p-0.5"
            >
              <button
                type="button"
                onClick={() => changeRounds(rounds - 1)}
                disabled={rounds <= MIN_ROUNDS}
                aria-label="Menos uma volta"
                className="h-8 w-8 rounded-full text-lg font-black transition hover:bg-[var(--theme-card)] disabled:opacity-40"
              >
                −
              </button>
              <span
                className="w-6 text-center text-lg font-black tabular-nums"
                aria-live="polite"
              >
                {rounds}
              </span>
              <button
                type="button"
                onClick={() => changeRounds(rounds + 1)}
                disabled={rounds >= MAX_ROUNDS}
                aria-label="Mais uma volta"
                className="h-8 w-8 rounded-full text-lg font-black transition hover:bg-[var(--theme-card)] disabled:opacity-40"
              >
                +
              </button>
            </div>
          ) : (
            <span className="rounded-full bg-[var(--theme-highlight)] px-3 py-1 text-sm font-bold tabular-nums text-[var(--theme-highlight-text)]">
              {rounds} {rounds === 1 ? "volta" : "voltas"}
            </span>
          )}
        </div>
      )}

      {isCollective && (
        <p className="theme-secondary text-sm">
          Cada jogador escreve <strong>uma palavra</strong> por vez, com 15s
          por turno, sem ninguém saber quem escreveu. No fim, a frase vira a{" "}
          <strong>corrida</strong> da turma, e os autores aparecem no pódio!
        </p>
      )}

      {gameMode === "boss" && (
        <p className="theme-secondary text-sm">
          A turma vira uma <strong>Party</strong> contra a Slime: cada jogador
          recebe uma palavra por vez, e cada acerto tira{" "}
          <strong>1 de HP</strong>. Derrotem o chefão em até 60 segundos!
        </p>
      )}

      {isTeam && (
        <p className="theme-secondary text-sm">
          A turma é dividida em <strong>2 equipes</strong>, e o carro do time
          avança com a <strong>média de progresso</strong> dos integrantes.
        </p>
      )}
    </section>
  );
}
