import { useEffect, useState } from "react";
import VehicleAvatar from "./VehicleAvatar.jsx";
import { getGhostProgress } from "../utils/ghost.js";

const VEHICLE_WIDTH = 60;
const FINISH_WIDTH = 20;
const LABEL_FLIP_PROGRESS = 60;

const CHECKER_PATTERN = {
  backgroundColor: "#F8FAFC",
  backgroundImage:
    "linear-gradient(45deg,#1E242B 25%,transparent 25%,transparent 75%,#1E242B 75%,#1E242B),linear-gradient(45deg,#1E242B 25%,transparent 25%,transparent 75%,#1E242B 75%,#1E242B)",
  backgroundPosition: "0 0,5px 5px",
  backgroundSize: "10px 10px",
};

function GhostLane({ ghost }) {
  const [now, setNow] = useState(() => Date.now());
  const progress = getGhostProgress({ ...ghost, now });
  const isRunning = Boolean(ghost.startTime) && progress < 100;

  useEffect(() => {
    if (!isRunning) return undefined;
    const intervalId = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(intervalId);
  }, [isRunning]);

  const alignLabelRight = progress > LABEL_FLIP_PROGRESS;

  return (
    <li
      className="race-lane relative rounded-lg border-2 border-dashed border-[#94A3B8]/70 bg-[#F1F5F9]/60 dark:border-[#52617A] dark:bg-[#28303B]/40"
      aria-label={`Carro Fantasma a ${ghost.wpm} PPM: ${progress}% do texto`}
    >
      <span
        aria-hidden="true"
        className="absolute bottom-[9px] left-3 border-t-2 border-dotted border-[#CBD5E1] dark:border-[#3E4C5E]"
        style={{ right: FINISH_WIDTH + 12 }}
      />
      <div
        className="absolute inset-y-0 left-3"
        style={{ right: FINISH_WIDTH + 12 }}
      >
        <div
          className="absolute bottom-1 z-10 transition-[left] duration-200 ease-linear"
          style={{
            left: `calc((100% - ${VEHICLE_WIDTH}px) * ${progress / 100})`,
            width: VEHICLE_WIDTH,
          }}
        >
          <span
            className={`absolute bottom-full mb-1 flex items-center gap-1.5 whitespace-nowrap rounded-md border border-dashed border-[#94A3B8] bg-[var(--theme-card)]/80 px-2.5 py-1 text-xs font-bold italic leading-none text-[#475569] dark:text-[#CBD5E1] ${
              alignLabelRight ? "right-0" : "left-0"
            }`}
          >
            <span>Fantasma · {ghost.wpm} PPM</span>
            <span className="tabular-nums not-italic">{progress}%</span>
          </span>
          <span className="block opacity-60">
            <VehicleAvatar emoji="👻" color="#94A3B8" size="sm" />
          </span>
        </div>
      </div>
    </li>
  );
}

export default function RaceTrack({
  players,
  currentPlayerId,
  showAllLanes = false,
  currentSuffix = " · você",
  ghost = null,
}) {
  const lanes = [
    ...players.filter((player) => player.id === currentPlayerId),
    ...players
      .filter((player) => player.id !== currentPlayerId)
      .sort((first, second) => (second.progress || 0) - (first.progress || 0)),
  ];

  const hasCurrentLane = lanes[0]?.id === currentPlayerId;

  return (
    <div style={{ "--lane-count": Math.max(lanes.length + (ghost ? 1 : 0), 1) }}>
      <div className={showAllLanes ? "" : "max-h-[264px] overflow-y-auto"}>
        <div className="relative">
          <ol>
            {ghost && !hasCurrentLane && <GhostLane ghost={ghost} />}
            {lanes.map((player, index) => {
              const progress = Math.max(0, Math.min(100, player.progress || 0));
              const isCurrent = player.id === currentPlayerId;
              const alignLabelRight = progress > LABEL_FLIP_PROGRESS;

              return [
                <li
                  key={player.id}
                  className={`race-lane relative rounded-lg ${isCurrent ? "bg-[var(--theme-highlight)]" : ""}`}
                >
                  {isCurrent && (
                    <span className="sr-only">Raia do jogador atual</span>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[9px] left-3 border-t-2 border-dashed border-[#B6C2D1] dark:border-[#4B5A70]"
                    style={{ right: FINISH_WIDTH + 12 }}
                  />

                  <div
                    className="absolute inset-y-0 left-3"
                    style={{ right: FINISH_WIDTH + 12 }}
                  >
                    <div
                      className="absolute bottom-1 z-10 transition-[left] duration-300 ease-out"
                      style={{
                        left: `calc((100% - ${VEHICLE_WIDTH}px) * ${progress / 100})`,
                        width: VEHICLE_WIDTH,
                      }}
                    >
                      <span
                        className={`absolute bottom-full mb-1 flex max-w-[240px] items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-bold leading-none shadow-sm ${
                          alignLabelRight ? "right-0" : "left-0"
                        } ${
                          isCurrent
                            ? "bg-[#C2410C] text-white"
                            : "bg-[#EEF2F6] text-[#1E242B] ring-1 ring-[#D5DEE8] dark:bg-[#28303B] dark:text-[#F8FAFC] dark:ring-[#3E4C5E]"
                        }`}
                      >
                        <span className="truncate">
                          {player.name}
                          {isCurrent ? currentSuffix : ""}
                        </span>
                        <span className="tabular-nums">{progress}%</span>
                      </span>
                      <VehicleAvatar
                        emoji={player.emoji}
                        color={player.color || "#2563eb"}
                        size="sm"
                      />
                    </div>
                  </div>
                </li>,
                ghost && hasCurrentLane && index === 0 && (
                  <GhostLane key="ghost-lane" ghost={ghost} />
                ),
              ];
            })}
          </ol>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-2 rounded-sm ring-1 ring-[#1E242B]/20 dark:ring-[#F8FAFC]/30"
            style={{ ...CHECKER_PATTERN, width: FINISH_WIDTH }}
          />
        </div>
      </div>
      <div className="theme-secondary mt-2 flex justify-between px-3 text-xs font-bold uppercase tracking-widest">
        <span>Largada</span>
        <span>Chegada</span>
      </div>
    </div>
  );
}
