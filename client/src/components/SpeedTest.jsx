import { useEffect, useLayoutEffect, useRef, useState } from "react";
import AppHeader from "./AppHeader.jsx";
import { ReadingToggle } from "./TypingArea.jsx";
import { shakeElement } from "./animations";
import { playSound } from "../services/sound.js";
import { useLargeText } from "../utils/readingPreferences.js";
import {
  DEFAULT_SPEED_TEST_SECONDS,
  SPEED_TEST_DURATIONS,
  SPEED_TEST_LEVELS,
  generateWords,
  getSpeedTestResult,
  readBestWpm,
  saveBestWpm,
} from "../utils/speedTest.js";

const MAX_EXTRA_LETTERS = 8;
const VISIBLE_WORDS_AHEAD = 60;
const PENDING_CLASS = "text-[#475569] dark:text-[#CBD5E1]";
const CORRECT_CLASS = "text-[#15803D] dark:text-[#4ADE80]";
const WRONG_CLASS =
  "rounded-sm bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#4C1D24] dark:text-[#FCA5A5]";

function createRound(level, seconds) {
  return {
    level,
    seconds,
    words: generateWords(level),
    typedWords: [],
    input: "",
    startTime: null,
    keystrokes: { correct: 0, wrong: 0 },
    bestBefore: readBestWpm(level, seconds),
  };
}

function Word({ word, typed, state }) {
  const letters = [...word];
  const typedLetters = [...typed];
  const length = Math.max(letters.length, typedLetters.length);
  const isWrongPast = state === "past" && typed !== word;
  const isCaretOnSpace = state === "current" && typedLetters.length >= length;

  return (
    <>
      <span
        data-active={state === "current" ? "true" : undefined}
        className={`inline-block whitespace-nowrap ${isWrongPast ? "underline decoration-[#DC2626] decoration-2 underline-offset-[6px]" : ""}`}
      >
        {Array.from({ length }, (_, index) => {
          const expected = letters[index];
          const actual = typedLetters[index];
          let className = PENDING_CLASS;
          if (actual !== undefined) {
            className =
              expected === undefined
                ? `${WRONG_CLASS} opacity-75`
                : actual === expected
                  ? CORRECT_CLASS
                  : WRONG_CLASS;
          } else if (state === "current" && index === typedLetters.length) {
            className = "typing-pending";
          }
          return (
            <span key={index} className={className}>
              {expected ?? actual}
            </span>
          );
        })}
      </span>
      <span className={isCaretOnSpace ? "typing-pending" : ""}> </span>
    </>
  );
}

function StatCard({ value, unit, label, isHighlighted = false }) {
  return (
    <section className="theme-card rounded-2xl border px-4 py-4 shadow-sm">
      <strong
        className={`block text-[28px] font-extrabold leading-tight tabular-nums ${isHighlighted ? "text-[#FF6B2B]" : ""}`}
      >
        {value}
        {unit && <span className="ml-1 text-lg font-bold">{unit}</span>}
      </strong>
      <span className="theme-secondary mt-1 block text-sm">{label}</span>
    </section>
  );
}

export default function SpeedTest({ onExit, isConnected, theme = "light", onToggleTheme }) {
  const [round, setRound] = useState(() =>
    createRound("Iniciante", DEFAULT_SPEED_TEST_SECONDS),
  );
  const [now, setNow] = useState(() => Date.now());
  const [isLargeText, setLargeText] = useLargeText();
  const inputRef = useRef(null);
  const boxRef = useRef(null);
  const linesRef = useRef(null);
  const composingRef = useRef(false);

  const { level, seconds, words, typedWords, input, startTime, keystrokes, bestBefore } = round;
  const limitMs = seconds * 1000;
  const elapsedMs = startTime ? Math.min(limitMs, now - startTime) : 0;
  const isTimeUp = Boolean(startTime) && now - startTime >= limitMs;
  const secondsLeft = Math.ceil((limitMs - elapsedMs) / 1000);
  const result = isTimeUp
    ? getSpeedTestResult({ words, typedWords, currentInput: input, keystrokes, elapsedMs: limitMs })
    : null;
  const liveWpm =
    !isTimeUp && elapsedMs >= 1000
      ? getSpeedTestResult({ words, typedWords, currentInput: input, keystrokes, elapsedMs }).wpm
      : 0;
  const isNewRecord = Boolean(result) && result.wpm > 0 && result.wpm > (bestBefore ?? -1);
  const currentIndex = typedWords.length;
  const currentWord = words[currentIndex] || "";
  const hasInputError = !currentWord.startsWith(input);
  const levelLabel = SPEED_TEST_LEVELS.find((option) => option.id === level)?.label ?? level;
  const textSizeClass = isLargeText
    ? "text-[34px] sm:text-[42px]"
    : "text-[28px] sm:text-[34px]";

  const restart = ({ nextLevel = level, nextSeconds = seconds } = {}) => {
    setRound(createRound(nextLevel, nextSeconds));
    setNow(Date.now());
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  useEffect(() => {
    if (!startTime || isTimeUp) return undefined;
    const intervalId = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(intervalId);
  }, [startTime, isTimeUp]);

  const finalWpm = result?.wpm ?? null;
  useEffect(() => {
    if (finalWpm === null) return;
    playSound("finished");
    if (isNewRecord) saveBestWpm(level, seconds, finalWpm);
  }, [finalWpm, isNewRecord, level, seconds]);

  useLayoutEffect(() => {
    const lines = linesRef.current;
    const active = lines?.querySelector("[data-active='true']");
    if (!lines || !active) return;
    const lineHeight = parseFloat(getComputedStyle(lines).lineHeight) || 1;
    const line = Math.round(active.offsetTop / lineHeight);
    const offset = Math.max(0, line - 1) * lineHeight;
    lines.style.transform = `translateY(-${offset}px)`;
  }, [currentIndex, words, isLargeText]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === "Tab" &&
        (isTimeUp || document.activeElement === inputRef.current)
      ) {
        event.preventDefault();
        restart();
        return;
      }
      if (
        event.key.length === 1 &&
        !event.ctrlKey &&
        !event.metaKey &&
        document.activeElement !== inputRef.current &&
        !["INPUT", "TEXTAREA", "BUTTON"].includes(document.activeElement?.tagName)
      ) {
        inputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  });

  const applyInput = (rawValue, { fromComposition = false, inputType = "" } = {}) => {
    if (isTimeUp) return;
    const value = rawValue.normalize("NFC");

    if (value.endsWith(" ")) {
      const typed = value.trim();
      if (!typed) {
        setRound((current) => ({ ...current, input: "" }));
        return;
      }
      const isCorrect = typed === currentWord;
      setRound((current) => {
        const nextTyped = [...current.typedWords, typed];
        const needsMore = current.words.length - nextTyped.length < VISIBLE_WORDS_AHEAD;
        return {
          ...current,
          typedWords: nextTyped,
          input: "",
          words: needsMore
            ? [...current.words, ...generateWords(current.level, 80, current.words.at(-1))]
            : current.words,
          keystrokes: {
            correct: current.keystrokes.correct + (isCorrect ? 1 : 0),
            wrong: current.keystrokes.wrong + (isCorrect ? 0 : 1),
          },
        };
      });
      return;
    }

    const previousLetters = [...input];
    const nextLetters = [...value];
    const added = nextLetters.length - previousLetters.length;
    const isPasteLike =
      inputType === "insertFromPaste" ||
      inputType === "insertFromDrop" ||
      added > (fromComposition ? 2 : 1);
    if (isPasteLike) {
      shakeElement(boxRef.current);
      return;
    }
    if (nextLetters.length > [...currentWord].length + MAX_EXTRA_LETTERS) return;

    const wordLetters = [...currentWord];
    let correct = 0;
    let wrong = 0;
    for (let index = previousLetters.length; index < nextLetters.length; index += 1) {
      if (nextLetters[index] === wordLetters[index]) correct += 1;
      else wrong += 1;
    }
    if (wrong > 0) playSound("typingError");

    setRound((current) => ({
      ...current,
      input: value,
      startTime: current.startTime ?? (value ? Date.now() : null),
      keystrokes: {
        correct: current.keystrokes.correct + correct,
        wrong: current.keystrokes.wrong + wrong,
      },
    }));
    if (!startTime && value) setNow(Date.now());
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Backspace" || input || typedWords.length === 0 || isTimeUp) return;
    const lastIndex = typedWords.length - 1;
    const lastTyped = typedWords[lastIndex];
    if (lastTyped === words[lastIndex]) return;
    event.preventDefault();
    setRound((current) => ({
      ...current,
      typedWords: current.typedWords.slice(0, -1),
      input: lastTyped,
    }));
  };

  const lastVisibleIndex = currentIndex + VISIBLE_WORDS_AHEAD;

  const levelPicker = (
    <section className="theme-card rounded-2xl border p-5 shadow-sm">
      <p className="theme-secondary text-xs font-bold uppercase tracking-widest">
        Duração
      </p>
      <div role="group" aria-label="Duração do teste" className="mt-3 flex flex-wrap gap-2">
        {SPEED_TEST_DURATIONS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === seconds}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              playSound("select");
              restart({ nextSeconds: option });
            }}
            className="pill-option rounded-full px-4 py-1.5 text-sm font-bold tabular-nums"
          >
            {option}s
          </button>
        ))}
      </div>
      <p className="theme-secondary mt-5 text-xs font-bold uppercase tracking-widest">
        Nível das palavras
      </p>
      <div role="group" aria-label="Nível das palavras" className="mt-3 flex flex-wrap gap-2">
        {SPEED_TEST_LEVELS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={option.id === level}
            title={option.hint}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              playSound("select");
              restart({ nextLevel: option.id });
            }}
            className="pill-option rounded-full px-4 py-1.5 text-sm font-bold"
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="theme-secondary mt-4 text-sm">
        Recorde ({levelLabel} · {seconds}s):{" "}
        <strong className="text-[var(--theme-text)] tabular-nums">
          {bestBefore !== null ? `${bestBefore} PPM` : "—"}
        </strong>
      </p>
    </section>
  );

  return (
    <main translate="no" className="notranslate theme-main min-h-screen px-4 pb-16 pt-3 sm:px-6">
      <AppHeader
        theme={theme}
        onToggleTheme={onToggleTheme}
        isConnected={isConnected}
        onHome={onExit}
        onLeave={onExit}
        leaveLabel="Sair"
      />

      <div className="mx-auto mt-6 flex max-w-[1120px] flex-col gap-6">
        {result ? (
          <section
            aria-live="polite"
            className="theme-card fade-up mx-auto w-full max-w-[920px] rounded-2xl border p-6 text-center shadow-sm sm:p-8"
          >
            <p className="theme-secondary text-sm font-extrabold uppercase tracking-widest">
              Sua velocidade · {levelLabel} · {seconds}s
            </p>
            {isNewRecord && bestBefore !== null && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FFB703] px-4 py-1.5 text-sm font-black uppercase tracking-wide text-[#3D2600] shadow-sm">
                <span aria-hidden="true">🏆</span> Novo Recorde!
              </p>
            )}
            <p className="mt-2 text-7xl font-black leading-none tabular-nums text-[#FF6B2B] sm:text-8xl">
              {result.wpm}
              <span className="ml-2 text-3xl font-extrabold sm:text-4xl">PPM</span>
            </p>
            <p className="mt-3 text-base font-bold">
              {isNewRecord
                ? bestBefore === null
                  ? `🏁 Primeiro recorde registrado em ${seconds}s neste nível!`
                  : `Seu recorde anterior era ${bestBefore} PPM.`
                : bestBefore !== null
                  ? `Seu recorde em ${seconds}s neste nível: ${bestBefore} PPM`
                  : ""}
            </p>
            <dl className="mx-auto mt-6 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Precisão", `${result.accuracy.toLocaleString("pt-BR")}%`],
                ["Palavras certas", result.correctWords],
                ["Palavras erradas", result.wrongWords],
                ["PPM bruto", result.rawWpm],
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
                onClick={() => {
                  playSound("click");
                  restart();
                }}
                className="rounded-xl bg-[#FF6B2B] px-8 py-3.5 text-lg font-bold text-white shadow-sm transition hover:bg-[#E55A1F]"
              >
                Tentar de novo
              </button>
              <button
                type="button"
                onClick={onExit}
                className="theme-card rounded-xl border-2 border-[var(--theme-border)] px-7 py-[12px] text-lg font-bold transition hover:border-[#FF6B2B]"
              >
                Voltar ao início
              </button>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
            <section
              ref={boxRef}
              className="theme-card flex flex-col rounded-2xl border p-6 shadow-sm sm:p-7"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-xl font-extrabold">Teste de Velocidade</h1>
                  <p className="theme-secondary mt-1 text-xs font-bold uppercase tracking-widest">
                    Palavras aleatórias · {levelLabel} · {seconds}s
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <ReadingToggle
                    pressed={isLargeText}
                    title={isLargeText ? "Voltar ao tamanho normal" : "Aumentar o texto"}
                    onToggle={() => {
                      setLargeText(!isLargeText);
                      inputRef.current?.focus();
                    }}
                  >
                    <span aria-hidden="true">Aa</span>{" "}
                    {isLargeText ? "Texto grande" : "Texto normal"}
                  </ReadingToggle>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => restart()}
                    title="Recomeçar (Tab)"
                    className="theme-secondary rounded-lg border border-[var(--theme-border)] px-2.5 py-1 text-xs font-bold transition hover:border-[var(--theme-text)] hover:text-[var(--theme-text)]"
                  >
                    ↻ Recomeçar
                  </button>
                </div>
              </div>

              <div
                aria-hidden="true"
                className={`mt-5 h-[calc(3*1.6em)] select-none overflow-hidden leading-[1.6] ${textSizeClass}`}
                onClick={() => inputRef.current?.focus()}
              >
                <div ref={linesRef} className="transition-transform duration-150">
                  {words.slice(0, lastVisibleIndex).map((word, index) => (
                    <Word
                      key={index}
                      word={word}
                      typed={index < currentIndex ? typedWords[index] : index === currentIndex ? input : ""}
                      state={index < currentIndex ? "past" : index === currentIndex ? "current" : "future"}
                    />
                  ))}
                </div>
              </div>

              <input
                id="speed-test-input"
                ref={inputRef}
                value={input}
                autoFocus
                aria-label={`Digite as palavras. Palavra atual: ${currentWord}`}
                onChange={(event) => {
                  if (composingRef.current) {
                    setRound((current) => ({ ...current, input: event.target.value }));
                    return;
                  }
                  applyInput(event.target.value, { inputType: event.nativeEvent?.inputType || "" });
                }}
                onCompositionStart={() => {
                  composingRef.current = true;
                }}
                onCompositionEnd={(event) => {
                  composingRef.current = false;
                  applyInput(event.currentTarget.value, { fromComposition: true });
                }}
                onKeyDown={handleKeyDown}
                onPaste={(event) => {
                  event.preventDefault();
                  shakeElement(boxRef.current);
                }}
                onDrop={(event) => event.preventDefault()}
                onContextMenu={(event) => event.preventDefault()}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`theme-input mt-6 h-14 w-full rounded-xl border-2 px-4 py-3 outline-none transition ${isLargeText ? "text-2xl" : "text-xl"} ${hasInputError ? "border-[#F87171] ring-2 ring-[#F87171]/10" : "border-[#FF6B2B] focus:ring-2 focus:ring-[#FF6B2B]/15"}`}
              />
            </section>

            <aside className="contents md:flex md:flex-col md:gap-4">
              <div className="order-first grid grid-cols-2 gap-4 md:order-none">
                <StatCard
                  value={secondsLeft}
                  unit="s"
                  label="Tempo restante"
                  isHighlighted={Boolean(startTime)}
                />
                <StatCard value={liveWpm} unit="PPM" label="Velocidade" />
              </div>
              {levelPicker}
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
