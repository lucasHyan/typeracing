import { useEffect, useRef, useState } from "react";
import { getLockedLength } from "./typingUtils";
import { useLargeText } from "../utils/readingPreferences.js";

export function ReadingToggle({ pressed, title, onToggle, children }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      title={title}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onToggle}
      className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
        pressed
          ? "border-[#FF6B2B] bg-[var(--theme-highlight)] text-[var(--theme-highlight-text)]"
          : "theme-secondary border-[var(--theme-border)] hover:border-[var(--theme-text)] hover:text-[var(--theme-text)]"
      }`}
    >
      {children}
    </button>
  );
}

export default function TypingArea({
  targetText,
  userInput,
  onInputChange,
  isFinished,
  difficulty = "Intermediário",
  raceStartTime = null,
  onBlockedAction,
  isCode = false,
}) {
  const inputRef = useRef(null);
  const [isLargeText, setLargeText] = useLargeText();

  const toggleLargeText = () => {
    setLargeText(!isLargeText);
    inputRef.current?.focus();
  };

  const textSizeClass = isCode
    ? isLargeText
      ? "text-xl leading-[1.75] sm:text-2xl"
      : "text-lg leading-[1.7] sm:text-xl"
    : isLargeText
      ? "text-[28px] leading-[1.55] sm:text-[32px]"
      : "text-[22px] leading-[1.6] sm:text-2xl";
  const [composingValue, setComposingValue] = useState(null);
  const committedCompositionRef = useRef(null);

  const handleCompositionStart = () => setComposingValue(userInput);

  const handleCompositionEnd = (event) => {
    const finalValue = event.currentTarget.value;
    setComposingValue(null);
    committedCompositionRef.current = finalValue;
    setTimeout(() => {
      if (committedCompositionRef.current === finalValue) {
        committedCompositionRef.current = null;
      }
    }, 50);
    onInputChange({
      target: { value: finalValue },
      nativeEvent: { inputType: "insertCompositionText" },
    });
  };

  const handleChange = (event) => {
    if (composingValue !== null || event.nativeEvent?.isComposing) {
      setComposingValue(event.target.value);
      return;
    }
    if (committedCompositionRef.current === event.target.value) {
      committedCompositionRef.current = null;
      return;
    }
    committedCompositionRef.current = null;
    onInputChange(event);
  };

  useEffect(() => {
    if (!isFinished && raceStartTime) {
      inputRef.current?.focus();
    }
  }, [targetText, raceStartTime, isFinished]);

  const blockClipboard = (event) => {
    event.preventDefault();
    onBlockedAction?.();
  };

  const lockedLength = getLockedLength(targetText, userInput);

  const keepCaretOutsideLockedText = (element) => {
    if (element.selectionStart < lockedLength) {
      const end = element.value.length;
      element.setSelectionRange(end, end);
    }
  };

  const handleSelect = (event) => keepCaretOutsideLockedText(event.currentTarget);

  const handleKeyDown = (event) => {
    if (event.key === "Backspace") {
      const { selectionStart, selectionEnd } = event.currentTarget;
      if (selectionStart === selectionEnd && selectionStart <= lockedLength) {
        event.preventDefault();
      }
      return;
    }
    if (event.key !== "Tab" || !isCode) return;
    event.preventDefault();
    let index = userInput.length;
    let spaces = "";
    while (targetText[index] === " ") {
      spaces += " ";
      index += 1;
    }
    if (!spaces) return;
    onInputChange({
      target: { value: userInput + spaces },
      nativeEvent: { inputType: "insertAutoIndent" },
    });
  };

  const hasError = targetText
    .split("")
    .slice(0, userInput.length)
    .some((character, index) => character !== userInput[index]);

  return (
    <section className="theme-card flex flex-col rounded-2xl border p-6 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">Continue digitando</h2>
          <p className="theme-secondary mt-1 text-xs font-bold uppercase tracking-widest">
            Trecho atual · {difficulty}
          </p>
        </div>
        <ReadingToggle
          pressed={isLargeText}
          title={isLargeText ? "Voltar ao tamanho normal" : "Aumentar o texto"}
          onToggle={toggleLargeText}
        >
          <span aria-hidden="true">Aa</span>{" "}
          {isLargeText ? "Texto grande" : "Texto normal"}
        </ReadingToggle>
      </div>

      <div
        translate="no"
        className={`notranslate theme-pending mt-5 select-none whitespace-pre-wrap break-words ${
          isCode ? "theme-elevated rounded-xl px-4 py-3 font-mono" : ""
        } ${textSizeClass}`}
        onCopy={blockClipboard}
        onCut={blockClipboard}
        onContextMenu={(event) => event.preventDefault()}
        onDragStart={(event) => event.preventDefault()}
      >
        {targetText.split("").map((character, index) => {
          let className = "text-[#475569] dark:text-[#CBD5E1]";

          if (index < userInput.length) {
            className =
              userInput[index] === character
                ? "text-[#15803D] dark:text-[#4ADE80]"
                : "rounded-sm bg-[#FEE2E2] text-[#B91C1C] dark:bg-[#4C1D24] dark:text-[#FCA5A5]";
          } else if (index === userInput.length) {
            className = "typing-pending";
          }

          return (
            <span
              key={`${character}-${index}`}
              className={className}
            >
              {character === "\n" ? (
                <>
                  <span aria-hidden="true" className="opacity-60">
                    ↵
                  </span>
                  {"\n"}
                </>
              ) : (
                character
              )}
            </span>
          );
        })}
      </div>

      <div className="mt-6">
        <textarea
          ref={inputRef}
          rows={isCode ? 5 : 1}
          onKeyDown={handleKeyDown}
          onSelect={handleSelect}
          onMouseUp={handleSelect}
          translate="no"
          value={composingValue ?? userInput}
          onChange={handleChange}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          disabled={isFinished}
          maxLength={targetText.length}
          placeholder={isFinished ? "Corrida concluída!" : ""}
          aria-label="Digite o texto da corrida"
          onPaste={blockClipboard}
          onDrop={blockClipboard}
          onCopy={blockClipboard}
          onCut={blockClipboard}
          onContextMenu={(event) => event.preventDefault()}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className={`theme-input w-full resize-none rounded-xl border-2 px-4 py-3 outline-none ${isCode ? `leading-[1.6] ${isLargeText ? "text-lg" : "text-base"}` : `h-14 ${isLargeText ? "text-xl" : "text-lg"}`} ${isCode ? "font-mono" : ""} transition placeholder:text-[var(--theme-secondary)] ${hasError ? "border-[#F87171] ring-2 ring-[#F87171]/10" : "border-[#FF6B2B] focus:ring-2 focus:ring-[#FF6B2B]/15"}`}
        />
        {hasError ? (
          <p className="theme-secondary mt-2 text-sm font-medium">
            Continue de onde parou. Corrija a letra em vermelho.
          </p>
        ) : (
          isCode && (
            <p className="theme-secondary mt-2 text-sm font-medium">
              Use <strong>Enter</strong> para quebrar a linha (↵) e{" "}
              <strong>Tab</strong> para completar a indentação.
            </p>
          )
        )}
      </div>
    </section>
  );
}
