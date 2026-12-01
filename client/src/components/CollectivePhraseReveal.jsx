const WORD_REVEAL_STEP = 0.3;
const MAX_ANIMATED_WORDS = 40;

export default function CollectivePhraseReveal({
  phrase = [],
  playerId,
  startDelay = 0,
}) {
  const revealDelay = (index) =>
    startDelay + Math.min(index, MAX_ANIMATED_WORDS) * WORD_REVEAL_STEP;

  const authors = phrase.reduce((list, entry) => {
    let author = list.find((item) => item.playerId === entry.playerId);
    if (!author) {
      author = {
        playerId: entry.playerId,
        name: entry.name,
        color: entry.color,
        words: [],
      };
      list.push(author);
    }
    author.words.push(entry.word);
    return list;
  }, []);

  return (
    <section
      aria-label="Frase coletiva da turma"
      className="theme-card rounded-3xl border-2 border-[#FFB703] px-6 py-6 shadow-sm sm:px-10"
    >
      <div className="text-center">
        <h2 className="text-2xl font-extrabold sm:text-3xl">
          A frase da turma! 🎉
        </h2>
        <p className="theme-secondary mt-1 text-sm">
          Agora dá para ver quem escreveu cada palavra.
        </p>
      </div>

      <p className="mt-6 flex flex-wrap items-start justify-center gap-x-3 gap-y-5">
        {phrase.map((entry, index) => (
          <span
            key={`${entry.playerId}-${index}`}
            className="fade-up inline-flex flex-col items-center"
            style={{ "--reveal-delay": `${revealDelay(index)}s` }}
          >
            <span
              className="border-b-4 pb-0.5 text-3xl font-extrabold leading-tight sm:text-4xl"
              style={{ borderColor: entry.color || "#2563eb" }}
            >
              {entry.word}
            </span>
            <span className="theme-secondary mt-1 max-w-[9rem] truncate text-xs font-bold">
              {entry.name}
            </span>
          </span>
        ))}
      </p>

      <div
        className="fade-up mt-6"
        style={{ "--reveal-delay": `${revealDelay(phrase.length)}s` }}
      >
        <h3 className="pb-2 text-base font-extrabold">Quem escreveu</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
          {authors.map((author) => (
            <li
              key={author.playerId}
              className={`flex items-start gap-3 rounded-xl px-3 py-2.5 ${
                author.playerId === playerId
                  ? "bg-[var(--theme-highlight)]"
                  : "theme-elevated"
              }`}
            >
              <span
                className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: author.color || "#2563eb" }}
              />
              <span className="min-w-0">
                <span className="block font-bold">
                  {author.name}
                  {author.playerId === playerId ? " (você)" : ""}
                </span>
                <span className="theme-secondary block break-words text-sm">
                  {author.words.join(" · ")}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
