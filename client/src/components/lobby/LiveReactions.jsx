import { useEffect, useRef, useState } from "react";
import socket from "../../services/socket";

const REACTIONS = [
  { emoji: "💀", label: "Caveira" },
  { emoji: "😂", label: "Risada" },
  { emoji: "😭", label: "Choro" },
  { emoji: "❤️", label: "Coração" },
  { emoji: "🔥", label: "Fogo" },
  { emoji: "🎉", label: "Comemoração" },
];
const REACTION_LIFETIME_MS = 2600;
const MAX_VISIBLE_REACTIONS = 40;
const CLICK_COOLDOWN_MS = 350;

export default function LiveReactions({
  roomCode,
  showBar = true,
  showLayer = true,
  placement = "full",
}) {
  const isEdges = placement === "edges";
  const [reactions, setReactions] = useState([]);
  const [coolingDown, setCoolingDown] = useState(false);
  const timeoutsRef = useRef(new Set());

  useEffect(() => {
    const timeouts = timeoutsRef.current;
    const handleReaction = (data) => {
      if (data?.roomCode !== roomCode) return;
      const onLeftEdge = Math.random() < 0.5;
      const edgeOffset = `${0.5 + Math.random() * 3}%`;
      const reaction = {
        ...data,
        key: `${data.id}-${Math.random().toString(36).slice(2, 7)}`,
        position: isEdges
          ? onLeftEdge
            ? { left: edgeOffset }
            : { right: edgeOffset }
          : { left: `${8 + Math.random() * 84}%` },
        drift: isEdges ? 0 : Math.round((Math.random() - 0.5) * 80),
      };
      setReactions((current) =>
        [...current, reaction].slice(-MAX_VISIBLE_REACTIONS),
      );
      const timeoutId = setTimeout(() => {
        timeouts.delete(timeoutId);
        setReactions((current) =>
          current.filter((item) => item.key !== reaction.key),
        );
      }, REACTION_LIFETIME_MS);
      timeouts.add(timeoutId);
    };

    socket.on("room_reaction", handleReaction);
    return () => {
      socket.off("room_reaction", handleReaction);
      timeouts.forEach(clearTimeout);
      timeouts.clear();
    };
  }, [roomCode, isEdges]);

  const sendReaction = (emoji) => {
    if (coolingDown) return;
    socket.emit("send_reaction", { roomCode, emoji });
    setCoolingDown(true);
    setTimeout(() => setCoolingDown(false), CLICK_COOLDOWN_MS);
  };

  return (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-40 overflow-hidden ${isEdges ? "hidden min-[1180px]:block" : ""}`}
      >
        {showLayer &&
          reactions.map((reaction) => (
          <span
            key={reaction.key}
            className={`reaction-float absolute flex flex-col items-center ${isEdges ? "bottom-6 opacity-90" : "bottom-24"}`}
            style={{
              ...reaction.position,
              "--reaction-drift": `${reaction.drift}px`,
            }}
          >
            <span
              className={`leading-none drop-shadow-md ${isEdges ? "text-3xl" : "text-5xl"}`}
            >
              {reaction.emoji}
            </span>
            <span
              className={`mt-1 truncate rounded-full px-2 py-0.5 font-bold text-white shadow-sm ${isEdges ? "max-w-[5rem] text-[10px]" : "max-w-[8rem] text-xs"}`}
              style={{ backgroundColor: reaction.color || "#FF6B2B" }}
            >
              {reaction.name}
            </span>
          </span>
        ))}
      </div>

      {showBar && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
          <div
            role="group"
            aria-label="Reações rápidas"
            className="theme-card flex items-center gap-1 rounded-full border px-2 py-1.5 shadow-lg"
          >
            <span className="theme-secondary hidden px-2 text-xs font-bold uppercase tracking-wide sm:inline">
              Reagir
            </span>
            {REACTIONS.map(({ emoji, label }) => (
              <button
                key={emoji}
                type="button"
                onClick={() => sendReaction(emoji)}
                disabled={coolingDown}
                aria-label={`Enviar reação: ${label}`}
                title={label}
                className="grid h-11 w-11 place-items-center rounded-full text-2xl transition hover:scale-110 hover:bg-[var(--theme-elevated)] active:scale-95 disabled:cursor-wait disabled:opacity-60"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
