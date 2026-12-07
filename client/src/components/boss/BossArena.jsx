import BossSprite from "./BossSprite.jsx";
import { formatSeconds } from "../../utils/boss.js";

function getHpColor(ratio) {
  if (ratio > 0.5) return "#16A34A";
  if (ratio > 0.2) return "#F59E0B";
  return "#DC2626";
}

export default function BossArena({
  variant,
  hp,
  maxHp,
  remainingMs,
  countdownSeconds = null,
  floats = [],
  hitCount = 0,
  large = false,
  spriteSize = 192,
  headerActions = null,
}) {
  const hasHp = typeof hp === "number" && maxHp > 0;
  const ratio = hasHp ? Math.max(0, hp / maxHp) : 1;
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));
  const isRunningOut = countdownSeconds === null && secondsLeft <= 10;

  return (
    <section
      aria-label={`Chefão ${variant.name}`}
      className={`flex flex-col ${large ? "gap-5" : "gap-3"}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p
            className={`theme-secondary font-extrabold uppercase tracking-widest ${large ? "text-sm" : "text-[11px]"}`}
          >
            Chefão
          </p>
          <h1
            className={`font-black leading-tight ${large ? "text-5xl" : "text-2xl sm:text-3xl"}`}
            style={{ color: variant.accent }}
          >
            {variant.name}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {headerActions}
          <span
            role="timer"
            aria-label={`${secondsLeft} segundos restantes`}
            className={`inline-flex items-center gap-2 rounded-full font-black tabular-nums text-white ${
              large ? "px-6 py-2.5 text-4xl" : "px-4 py-1.5 text-xl"
            } ${isRunningOut ? "animate-pulse bg-[#DC2626]" : "bg-[#FF6B2B]"}`}
          >
            <span aria-hidden="true">⏱</span>
            {formatSeconds(remainingMs)}
          </span>
        </div>
      </div>

      <div>
        <div
          className={`flex items-baseline justify-between font-extrabold ${large ? "text-2xl" : "text-sm"}`}
        >
          <span>HP</span>
          <span className="tabular-nums">
            {hasHp ? `${hp} / ${maxHp}` : "—"}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Vida do chefão"
          aria-valuemin={0}
          aria-valuemax={hasHp ? maxHp : 100}
          aria-valuenow={hasHp ? hp : 100}
          className={`mt-1.5 overflow-hidden rounded-full border border-[var(--theme-border)] bg-[var(--theme-elevated)] ${large ? "h-8" : "h-4"}`}
        >
          <div
            className="h-full rounded-full transition-[width,background-color] duration-300 ease-out"
            style={{
              width: `${ratio * 100}%`,
              backgroundColor: getHpColor(ratio),
            }}
          />
        </div>
      </div>

      <div
        className={`theme-elevated relative grid place-items-center overflow-hidden rounded-2xl ${large ? "min-h-[400px] py-8" : "min-h-[230px] py-5"}`}
      >
        <BossSprite
          variant={variant}
          size={spriteSize}
          hitCount={hitCount}
          label={`${variant.name}, ${hasHp ? `${hp} de ${maxHp} de vida` : "pronta para a batalha"}`}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {floats.map((float) => (
            <span
              key={float.id}
              className="boss-damage-float absolute flex flex-col items-center"
              style={{ left: `${float.left}%`, top: `${float.top}%` }}
            >
              <span
                className={`font-black text-[#DC2626] drop-shadow-[0_2px_0_rgba(255,255,255,0.9)] dark:text-[#F87171] dark:drop-shadow-[0_2px_0_rgba(0,0,0,0.6)] ${large ? "text-5xl" : "text-3xl"}`}
              >
                -{float.damage}
              </span>
              <span
                className={`mt-0.5 max-w-[8rem] truncate rounded-full px-2 py-0.5 font-bold text-white ${large ? "text-sm" : "text-[10px]"}`}
                style={{ backgroundColor: float.color || "#FF6B2B" }}
              >
                {float.name}
              </span>
            </span>
          ))}
        </div>
        {countdownSeconds !== null && (
          <div
            aria-live="polite"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[var(--theme-background)]/50 backdrop-blur-[2px]"
          >
            <span className="text-lg font-extrabold">Prepare-se!</span>
            <span className="grid h-24 w-24 place-items-center rounded-full border-4 border-white bg-[#FF6B2B] text-5xl font-black text-white shadow-xl">
              {countdownSeconds}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
