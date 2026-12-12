import { useEffect, useRef, useState } from "react";
import AppHeader from "./AppHeader.jsx";
import TypingArea from "./TypingArea.jsx";
import { shakeElement } from "./animations";
import { getInputUpdate, keepsLockedPrefix } from "./typingUtils";
import { playSound } from "../services/sound.js";
import {
  TRAINING_LESSONS,
  formatTrainingSeconds,
  getTrainingRank,
  getTrainingResult,
  readBestScore,
  saveBestScore,
} from "../utils/training.js";

const LEFT_HOME_KEYS = ["A", "S", "D", "F"];
const RIGHT_HOME_KEYS = ["J", "K", "L", "Ç"];
const ANCHOR_KEYS = ["F", "J"];
const EDGE_KEYS = ["A", "Ç"];
const LIGHT_SHAKE = 0.4;

const sumLength = (steps) => steps.reduce((sum, step) => sum + step.length, 0);

function createSession(lesson) {
  return {
    lessonId: lesson.id,
    stepIndex: 0,
    input: "",
    startTime: null,
    finishedAt: null,
    errors: 0,
    sessionKey: Date.now(),
    bestBefore: readBestScore(lesson.id),
  };
}

function KeyCap({ label, focusKeys, supportKeys }) {
  const isAnchor = ANCHOR_KEYS.includes(label);
  const isEdge = EDGE_KEYS.includes(label);
  const isFocus = focusKeys.includes(label);
  const isSupport = supportKeys.includes(label);
  return (
    <span
      className={`relative ${isEdge ? "hidden sm:grid" : "grid"} h-10 w-10 place-items-center rounded-lg border-2 text-lg font-black shadow-[0_3px_0_var(--theme-border)] sm:h-12 sm:w-12 ${
        isFocus
          ? "border-[#FF6B2B] bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]"
          : isSupport
            ? "border-[#00A8E8] bg-[var(--theme-card)] text-[#0077A8] dark:text-[#7DD3FC]"
            : "theme-elevated theme-secondary border-[var(--theme-border)]"
      }`}
    >
      {label}
      {isAnchor && (
        <span className="absolute bottom-1.5 h-[3px] w-3 rounded-full bg-current" />
      )}
    </span>
  );
}

function HomeRow({ focusKeys, supportKeys }) {
  return (
    <div aria-hidden="true" className="flex items-center justify-center gap-1.5 sm:gap-2">
      {LEFT_HOME_KEYS.map((key) => (
        <KeyCap key={key} label={key} focusKeys={focusKeys} supportKeys={supportKeys} />
      ))}
      <span className="w-3 sm:w-6" />
      {RIGHT_HOME_KEYS.map((key) => (
        <KeyCap key={key} label={key} focusKeys={focusKeys} supportKeys={supportKeys} />
      ))}
    </div>
  );
}

function StatCard({ value, label }) {
  return (
    <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
      <strong className="block text-[28px] font-extrabold leading-tight tabular-nums">
        {value}
      </strong>
      <span className="theme-secondary mt-1 block text-sm">{label}</span>
    </section>
  );
}

function Stars({ count }) {
  return (
    <p
      role="img"
      aria-label={`${count} de 3 estrelas`}
      className="flex justify-center gap-2 text-5xl leading-none sm:text-6xl"
    >
      {[1, 2, 3].map((index) => (
        <span
          key={index}
          aria-hidden="true"
          className={index <= count ? "text-[#FFB703] drop-shadow-sm" : "text-[var(--theme-border)]"}
        >
          ★
        </span>
      ))}
    </p>
  );
}

export default function Training({ onExit, isConnected, theme = "light", onToggleTheme }) {
  const [session, setSession] = useState(() => createSession(TRAINING_LESSONS[0]));
  const [now, setNow] = useState(() => Date.now());
  const typingRef = useRef(null);

  const { lessonId, stepIndex, input, startTime, finishedAt, errors, sessionKey, bestBefore } =
    session;
  const lessonIndex = TRAINING_LESSONS.findIndex((item) => item.id === lessonId);
  const lesson = TRAINING_LESSONS[lessonIndex];
  const nextLesson = TRAINING_LESSONS[lessonIndex + 1] ?? null;
  const totalChars = sumLength(lesson.steps);
  const targetText = lesson.steps[stepIndex];
  const isFinished = finishedAt !== null;
  const elapsedMs = startTime ? (finishedAt ?? now) - startTime : 0;
  const result = isFinished
    ? getTrainingResult({ totalChars, errors, elapsedMs })
    : null;
  const rank = result ? getTrainingRank(result.score, lesson.masterTitle) : null;
  const isNewRecord = Boolean(result) && result.score > (bestBefore ?? -1);
  const typedChars =
    sumLength(lesson.steps.slice(0, stepIndex)) + input.length;
  const liveAccuracy =
    typedChars + errors > 0
      ? Math.round((typedChars / (typedChars + errors)) * 100)
      : 100;

  useEffect(() => {
    if (!startTime || isFinished) return undefined;
    const intervalId = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(intervalId);
  }, [startTime, isFinished]);

  const finalScore = result?.score ?? null;
  useEffect(() => {
    if (finalScore === null) return;
    playSound("finished");
    if (isNewRecord) saveBestScore(lessonId, finalScore);
  }, [finalScore, isNewRecord, lessonId]);

  const restart = (targetLesson = lesson) => {
    playSound("click");
    setSession(createSession(targetLesson));
    setNow(Date.now());
  };

  const handleInputChange = (event) => {
    if (isFinished) return;
    const value = event.target.value;
    if (!keepsLockedPrefix(targetText, input, value)) return;

    const inputType = event.nativeEvent?.inputType || "";
    const isComposition =
      inputType === "insertCompositionText" && value.length - input.length <= 3;
    const isPasteLike =
      !isComposition &&
      (inputType === "insertFromPaste" ||
        inputType === "insertFromDrop" ||
        value.length - input.length > 1);
    if (isPasteLike) {
      shakeElement(typingRef.current);
      return;
    }

    const { input: nextInput, shouldShake } = getInputUpdate(targetText, input, value);
    let newErrors = 0;
    for (let index = input.length; index < nextInput.length; index += 1) {
      if (nextInput[index] !== targetText[index]) newErrors += 1;
    }
    if (newErrors > 0 || shouldShake) {
      shakeElement(typingRef.current, LIGHT_SHAKE);
      if (newErrors > 0) playSound("typingError");
    }

    const timestamp = Date.now();
    const isStepDone = nextInput === targetText;
    const isLastStep = stepIndex === lesson.steps.length - 1;
    if (isStepDone && !isLastStep) playSound("select");

    setSession((current) => ({
      ...current,
      startTime: current.startTime ?? (nextInput ? timestamp : null),
      errors: current.errors + newErrors,
      stepIndex: isStepDone && !isLastStep ? current.stepIndex + 1 : current.stepIndex,
      input: isStepDone && !isLastStep ? "" : nextInput,
      finishedAt: isStepDone && isLastStep ? timestamp : null,
    }));
    setNow(timestamp);
  };

  return (
    <main translate="no" className="notranslate theme-main min-h-screen px-4 pb-16 pt-3 sm:px-6">
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        isConnected={isConnected}
        onHome={onExit}
        onLeave={onExit}
        leaveLabel="Voltar ao início"
      />

      <div className="mx-auto mt-6 flex max-w-[1120px] flex-col gap-6">
        {result ? (
          <section
            aria-live="polite"
            className="theme-card fade-up mx-auto w-full max-w-[920px] rounded-2xl border p-6 text-center shadow-sm sm:p-8"
          >
            <p className="theme-secondary text-sm font-extrabold uppercase tracking-widest">
              {lesson.title}
            </p>
            <div className="mt-4">
              <Stars count={rank.stars} />
            </div>
            <h1 className="mt-3 text-3xl font-black sm:text-4xl">{rank.title}</h1>
            <p className="mt-4 text-7xl font-black leading-none tabular-nums text-[#FF6B2B] sm:text-8xl">
              {result.score}
              <span className="theme-secondary ml-2 text-2xl font-extrabold sm:text-3xl">
                / 1000
              </span>
            </p>
            <p className="mt-3 text-base font-bold">
              {isNewRecord
                ? bestBefore === null
                  ? "🏁 Primeiro recorde registrado nesta lição!"
                  : `🏆 Novo recorde! O anterior era ${bestBefore} pontos.`
                : `Seu recorde nesta lição: ${bestBefore} pontos`}
            </p>
            <dl className="mx-auto mt-6 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Tempo total", formatTrainingSeconds(result.elapsedMs)],
                ["Velocidade média", `${result.wpm} PPM`],
                ["Precisão", `${result.accuracy.toLocaleString("pt-BR")}%`],
                ["Erros", result.errors],
              ].map(([label, value]) => (
                <div key={label} className="theme-elevated flex flex-col-reverse rounded-xl px-3 py-3">
                  <dt className="theme-secondary mt-1 text-xs font-bold uppercase tracking-wide">
                    {label}
                  </dt>
                  <dd className="text-2xl font-black tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => restart()}
                className="rounded-xl bg-[#FF6B2B] px-8 py-3.5 text-lg font-bold text-white shadow-sm transition hover:bg-[#E55A1F]"
              >
                Treinar Novamente
              </button>
              {nextLesson && (
                <button
                  type="button"
                  onClick={() => restart(nextLesson)}
                  className="rounded-xl bg-[#00A8E8] px-7 py-3.5 text-lg font-bold text-white shadow-sm transition hover:bg-[#0090C7]"
                >
                  Próxima Lição →
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="theme-card rounded-xl border-2 border-[var(--theme-border)] px-7 py-[12px] text-lg font-bold transition hover:border-[#FF6B2B]"
              >
                Voltar ao Início
              </button>
            </div>
          </section>
        ) : (
          <>
            <section className="theme-card rounded-2xl border p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="theme-secondary text-xs font-bold uppercase tracking-widest">
                  🎯 Treino guiado
                </p>
                <div role="group" aria-label="Escolha a lição" className="flex flex-wrap gap-1.5">
                  {TRAINING_LESSONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.id === lessonId}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        if (item.id !== lessonId) restart(item);
                      }}
                      className="pill-option rounded-full px-3.5 py-1.5 text-sm font-bold"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-2xl font-extrabold sm:text-3xl">{lesson.title}</h1>
                <span className="rounded-full bg-[var(--theme-highlight)] px-4 py-1.5 text-sm font-extrabold tabular-nums text-[var(--theme-highlight-text)]">
                  Etapa {stepIndex + 1} de {lesson.steps.length}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Etapas da lição"
                aria-valuemin={0}
                aria-valuemax={lesson.steps.length}
                aria-valuenow={stepIndex}
                className="mt-4 grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${lesson.steps.length}, minmax(0, 1fr))` }}
              >
                {lesson.steps.map((step, index) => (
                  <span
                    key={step}
                    className={`h-2.5 rounded-full transition-colors ${
                      index < stepIndex
                        ? "bg-[#16A34A]"
                        : index === stepIndex
                          ? "bg-[#FF6B2B]"
                          : "bg-[var(--theme-elevated)]"
                    }`}
                  />
                ))}
              </div>
              <div className="theme-elevated mt-5 flex flex-col items-center gap-4 rounded-xl p-4 lg:flex-row lg:gap-6">
                <HomeRow focusKeys={lesson.focusKeys} supportKeys={lesson.supportKeys} />
                <p className="text-base font-medium leading-relaxed">
                  <span aria-hidden="true">☝️ </span>
                  {lesson.instruction}
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
              <div ref={typingRef}>
                <TypingArea
                  key={sessionKey}
                  targetText={targetText}
                  userInput={input}
                  onInputChange={handleInputChange}
                  isFinished={isFinished}
                  raceStartTime={sessionKey}
                  difficulty={`Etapa ${stepIndex + 1} de ${lesson.steps.length}`}
                  onBlockedAction={() => shakeElement(typingRef.current, LIGHT_SHAKE)}
                />
              </div>
              <aside className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <StatCard value={formatTrainingSeconds(elapsedMs)} label="Tempo" />
                  <StatCard value={`${liveAccuracy}%`} label="Precisão" />
                </div>
                <section className="theme-card rounded-2xl border p-5 shadow-sm">
                  <p className="theme-secondary text-xs font-bold uppercase tracking-widest">
                    Seu recorde
                  </p>
                  <p className="mt-1 text-2xl font-extrabold tabular-nums">
                    {bestBefore !== null ? `${bestBefore} pontos` : "—"}
                  </p>
                  <button
                    type="button"
                    onClick={() => restart()}
                    className="theme-secondary mt-3 rounded-lg border border-[var(--theme-border)] px-2.5 py-1 text-xs font-bold transition hover:border-[var(--theme-text)] hover:text-[var(--theme-text)]"
                  >
                    ↻ Recomeçar lição
                  </button>
                </section>
              </aside>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
