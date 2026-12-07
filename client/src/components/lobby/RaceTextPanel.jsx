import { useEffect, useMemo, useRef, useState } from "react";
import BossSprite from "../boss/BossSprite.jsx";
import { getBossVariant, getBossWordSample } from "../../utils/boss.js";
import { playSound } from "../../services/sound.js";
import {
  CUSTOM_DIFFICULTY,
  DIFFICULTIES,
  MAX_RACE_TEXT_LENGTH,
  MIN_RACE_TEXT_LENGTH,
  normalizeRaceText,
} from "../../raceTexts.js";

const DIFFICULTY_HINTS = {
  Infantil: "Sem acentos",
  Iniciante: "Frases curtas",
  Intermediário: "Frases longas",
  Programador: "Trechos de código",
  [CUSTOM_DIFFICULTY]: "Seu Ctrl+C",
};

function isEditableTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

function TextPreview({ text, isCode }) {
  return (
    <pre
      className={`max-h-56 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-words leading-relaxed ${
        isCode ? "font-mono text-[15px]" : "font-sans text-base"
      }`}
    >
      {text}
    </pre>
  );
}

export default function RaceTextPanel({
  room,
  isHost,
  onDifficultyChange,
  onRoomTextChange,
  isBossMode = false,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState(null);
  const editorRef = useRef(null);
  const difficulty = room.isCustomText
    ? CUSTOM_DIFFICULTY
    : room.difficulty || "Iniciante";
  const isCustom = difficulty === CUSTOM_DIFFICULTY;
  const text = room.targetText || "";
  const isCode = difficulty === "Programador" || text.includes("\n");
  const bossVariant = getBossVariant(room);
  const bossCustomText = room.isCustomText ? room.targetText : "";
  const bossSample = useMemo(
    () =>
      isBossMode
        ? getBossWordSample({
            difficulty,
            isCustomText: Boolean(bossCustomText),
            targetText: bossCustomText,
          })
        : [],
    [isBossMode, difficulty, bossCustomText],
  );

  const showFeedback = (message, isError = false) =>
    setFeedback({ message, isError });

  const applyText = (rawText) => {
    const nextText = normalizeRaceText(rawText);
    if (nextText.length < MIN_RACE_TEXT_LENGTH) {
      playSound("error");
      showFeedback(
        `O texto precisa ter pelo menos ${MIN_RACE_TEXT_LENGTH} caracteres.`,
        true,
      );
      return false;
    }
    onRoomTextChange?.(nextText);
    playSound("confirm");
    setIsEditing(false);
    showFeedback(
      rawText.length > MAX_RACE_TEXT_LENGTH
        ? `Texto colado! Ele foi cortado em ${MAX_RACE_TEXT_LENGTH} caracteres.`
        : "Texto colado! Ele será usado na próxima corrida.",
    );
    return true;
  };

  const openEditor = (initialText = "", message = null) => {
    setDraft(initialText);
    setIsEditing(true);
    setFeedback(message);
    requestAnimationFrame(() => editorRef.current?.focus());
  };

  const pasteFromClipboard = async () => {
    try {
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText.trim()) {
        if (applyText(clipboardText)) return;
        openEditor(clipboardText);
        return;
      }
      openEditor("", {
        message: "A área de transferência está vazia. Copie um texto e dê Ctrl+V aqui.",
        isError: true,
      });
    } catch {
      openEditor("", {
        message: "O navegador não deixou ler a área de transferência. Dê Ctrl+V aqui.",
        isError: false,
      });
    }
  };

  const handleDifficultyClick = (option) => {
    playSound("select");
    setFeedback(null);
    if (option === CUSTOM_DIFFICULTY) {
      pasteFromClipboard();
      return;
    }
    setIsEditing(false);
    onDifficultyChange?.(option);
  };

  const applyTextRef = useRef(applyText);
  useEffect(() => {
    applyTextRef.current = applyText;
  });
  useEffect(() => {
    if (!isHost) return undefined;
    const handlePaste = (event) => {
      if (isEditableTarget(event.target)) return;
      const pasted = event.clipboardData?.getData("text/plain") || "";
      if (!pasted.trim()) return;
      event.preventDefault();
      applyTextRef.current(pasted);
    };
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [isHost]);

  useEffect(() => {
    if (!feedback || feedback.isError) return undefined;
    const timeoutId = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(timeoutId);
  }, [feedback]);

  const handleEditorPaste = (event) => {
    if (draft.trim()) return;
    const pasted = event.clipboardData?.getData("text/plain") || "";
    if (!pasted.trim()) return;
    event.preventDefault();
    if (!applyText(pasted)) setDraft(pasted);
  };

  const normalizedDraftLength = normalizeRaceText(draft).length;

  return (
    <section className="flex flex-col gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold">
          {isBossMode ? "Dificuldade & Chefão" : "Dificuldade & Texto"}
        </h2>
        {isHost ? (
          <div
            role="group"
            aria-label="Dificuldade"
            className="flex flex-wrap items-center gap-1.5"
          >
            {DIFFICULTIES.map((option) => {
              const isSelected =
                option === difficulty ||
                (option === CUSTOM_DIFFICULTY && isEditing);
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleDifficultyClick(option)}
                  aria-pressed={isSelected}
                  title={
                    option === CUSTOM_DIFFICULTY
                      ? "Usa o texto que você copiou (Ctrl+C)"
                      : option === difficulty
                        ? "Sortear outro texto deste nível"
                        : DIFFICULTY_HINTS[option]
                  }
                  className="pill-option rounded-full px-3 py-1 text-[13px] font-bold"
                >
                  {option === CUSTOM_DIFFICULTY ? "📋 " : ""}
                  {option}
                </button>
              );
            })}
          </div>
        ) : (
          <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${isCustom ? "bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]" : "theme-elevated theme-secondary"}`}>
            {difficulty}
          </span>
        )}
      </header>

      {isHost && isEditing ? (
        <div>
          <label htmlFor="custom-race-text" className="sr-only">
            Texto customizado da partida
          </label>
          <textarea
            id="custom-race-text"
            ref={editorRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onPaste={handleEditorPaste}
            rows={6}
            maxLength={MAX_RACE_TEXT_LENGTH * 2}
            placeholder="Dê Ctrl+V aqui para colar uma frase, um parágrafo ou um trecho de código..."
            spellCheck={false}
            className="theme-input w-full resize-y rounded-xl border-2 px-4 py-3 font-mono text-[15px] leading-relaxed outline-none transition placeholder:font-sans placeholder:text-[var(--theme-secondary)] focus:border-[#FF6B2B]"
          />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <span
              className={`text-sm font-medium ${
                normalizedDraftLength > 0 &&
                normalizedDraftLength < MIN_RACE_TEXT_LENGTH
                  ? "text-[#B91C1C] dark:text-[#FCA5A5]"
                  : "theme-secondary"
              }`}
            >
              {normalizedDraftLength}/{MAX_RACE_TEXT_LENGTH} caracteres
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setFeedback(null);
                }}
                className="theme-secondary cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold hover:text-[var(--theme-text)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => applyText(draft)}
                disabled={normalizedDraftLength < MIN_RACE_TEXT_LENGTH}
                className="cursor-pointer rounded-lg bg-[#FF6B2B] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#E55A1F] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Usar este texto
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="theme-elevated flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center">
            {isBossMode ? (
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <BossSprite variant={bossVariant} size={96} />
                <div className="min-w-0">
                  <p
                    className="text-xl font-black"
                    style={{ color: bossVariant.accent }}
                  >
                    {bossVariant.name}
                  </p>
                  <p className="theme-secondary text-sm">
                    {isCustom
                      ? "Palavras tiradas do seu texto, uma por vez. Por exemplo:"
                      : "Palavras deste nível, uma por vez. Por exemplo:"}
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Exemplos de palavras">
                    {bossSample.map((word) => (
                      <li
                        key={word}
                        className="rounded-md border border-[var(--theme-border)] bg-[var(--theme-card)] px-2 py-0.5 font-mono text-sm font-bold"
                      >
                        {word}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <>
                <p className="sr-only">Texto que será digitado:</p>
                <TextPreview text={text} isCode={isCode} />
              </>
            )}
            {isHost &&
              (isCustom ? (
                <div className="flex shrink-0 gap-2 sm:flex-col">
                  <button
                    type="button"
                    onClick={pasteFromClipboard}
                    className="chunky-ghost rounded-xl px-3.5 py-2 text-[13px] font-bold"
                  >
                    📋 Colar outro
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditor(text)}
                    className="chunky-ghost rounded-xl px-3.5 py-2 text-[13px] font-bold"
                  >
                    ✏️ Editar
                  </button>
                </div>
              ) : isBossMode ? null : (
                <button
                  type="button"
                  onClick={() => handleDifficultyClick(difficulty)}
                  className="chunky-ghost shrink-0 self-start rounded-xl px-3.5 py-2 text-[13px] font-bold sm:self-center"
                >
                  🎲 Sortear
                </button>
              ))}
          </div>
          {isHost && (
            <p className="theme-secondary text-xs">
              Dica: dê{" "}
              <kbd className="theme-elevated rounded border border-[var(--theme-border)] px-1.5 py-0.5 font-mono text-[11px] font-bold">
                Ctrl
              </kbd>{" "}
              +{" "}
              <kbd className="theme-elevated rounded border border-[var(--theme-border)] px-1.5 py-0.5 font-mono text-[11px] font-bold">
                V
              </kbd>{" "}
              nesta tela para usar um texto copiado.
            </p>
          )}
        </>
      )}

      {feedback && (
        <p
          role="status"
          className={`text-sm font-semibold ${
            feedback.isError
              ? "text-[#B91C1C] dark:text-[#FCA5A5]"
              : "text-[#15803D] dark:text-[#4ADE80]"
          }`}
        >
          {feedback.message}
        </p>
      )}
    </section>
  );
}
