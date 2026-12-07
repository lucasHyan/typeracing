import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import LobbyPage from "./pages/LobbyPage.jsx";
import RacePage from "./pages/RacePage.jsx";
import ResultsPage from "./pages/ResultsPage.jsx";
import CollectivePage from "./pages/CollectivePage.jsx";
import BossPage from "./pages/BossPage.jsx";
import socket from "./services/socket.js";
import { playSound } from "./services/sound.js";
import { playersById } from "./utils/gamePresentation.js";
import { getPlayerId } from "./utils/playerIdentity.js";

const THEME_STORAGE_KEY = "typeracing_theme";

function getInitialTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

function App() {
  const [room, setRoom] = useState(null);
  const [race, setRace] = useState(null);
  const [roomMessage, setRoomMessage] = useState("");
  const [theme, setTheme] = useState(getInitialTheme);

  useLayoutEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((currentTheme) => (currentTheme === "dark" ? "light" : "dark"));
  }, []);

  const handleRoomDataChange = useCallback((roomData) => {
    setRoom(roomData);
  }, []);

  const handleLeaveRoom = useCallback(() => {
    playSound("leave");
    if (room?.code) {
      socket.emit("leave_room", { roomCode: room.code });
    }
    sessionStorage.removeItem("typeracing-player-id");
    setRoom(null);
    setRace(null);
    setRoomMessage("");
  }, [room]);

  useEffect(() => {
    const handleConnect = () => {
      socket.emit("reconnect_player", { playerId: getPlayerId() });
    };

    const handlePlayerReconnected = ({ room }) => {
      if (!room) return;
      setRoom(room);
      setRoomMessage("");
      setRace(
        room.status === "racing"
          ? {
              roomCode: room.code,
              targetText: room.targetText,
              startTime: room.startedAt,
            }
          : null,
      );
    };

    const handleRaceStarted = (data) => {
      setRoom((currentRoom) =>
        currentRoom
          ? {
              ...currentRoom,
              code: data.roomCode || currentRoom.code,
              status: "racing",
              targetText: data.targetText,
              countdownSeconds: null,
              finishDeadline: null,
              finishSecondsRemaining: null,
              players: data.players
                ? playersById(data.players)
                : currentRoom.players,
              boss: data.boss || null,
            }
          : currentRoom,
      );
      setRace({
        roomCode: data.roomCode,
        targetText: data.targetText,
        startTime: data.startTime,
      });
      setRoomMessage("");
    };

    const handleRaceCountdown = (data) => {
      setRoom((currentRoom) =>
        currentRoom?.code === data.roomCode
          ? {
              ...currentRoom,
              status: "countdown",
              targetText: data.targetText,
              countdownSeconds: data.secondsRemaining,
              finishDeadline: null,
              finishSecondsRemaining: null,
              boss: null,
              bossResult: null,
              bossWord: null,
            }
          : currentRoom,
      );
      setRace(null);
    };

    const handlePlayersUpdated = (data) => {
      if (!Array.isArray(data?.players)) return;
      setRoom((currentRoom) =>
        currentRoom
          ? {
              ...currentRoom,
              players: playersById(data.players),
            }
          : currentRoom,
      );
    };

    const handleRaceTimer = (data) => {
      setRoom((currentRoom) =>
        currentRoom?.code === data.roomCode
          ? {
              ...currentRoom,
              finishSecondsRemaining: data.secondsRemaining,
              raceEndAt: data.raceEndAt || currentRoom.raceEndAt,
            }
          : currentRoom,
      );
    };

    const handleRaceFinished = (data) => {
      setRoom((currentRoom) =>
        currentRoom
          ? {
              ...currentRoom,
              status: "finished",
              finishDeadline: null,
              finishSecondsRemaining: null,
              players: data.players
                ? playersById(data.players)
                : currentRoom.players,
              results: data.results || [],
              raceEndAt: null,
              gameMode: data.gameMode || currentRoom.gameMode,
              collective: null,
              collectivePhrase: data.collectivePhrase || null,
              teamResults: data.teamResults || null,
              boss: null,
              bossWord: null,
              bossResult: data.bossResult || null,
            }
          : currentRoom,
      );
    };

    const handleBossWord = (data) => {
      setRoom((currentRoom) =>
        currentRoom?.code === data.roomCode
          ? {
              ...currentRoom,
              bossWord: data.word,
              bossWordNumber: data.wordNumber,
              bossWordVersion: (currentRoom.bossWordVersion || 0) + 1,
            }
          : currentRoom,
      );
    };

    const handleBossHit = (data) => {
      setRoom((currentRoom) => {
        if (currentRoom?.code !== data.roomCode || !currentRoom.boss) {
          return currentRoom;
        }
        const { hit } = data;
        const boss = currentRoom.boss;
        if (boss.feed?.some((item) => item.id === hit.id)) return currentRoom;
        return {
          ...currentRoom,
          boss: {
            ...boss,
            hp: data.hp,
            maxHp: data.maxHp,
            feed: [hit, ...(boss.feed || [])].slice(0, 8),
            damage: {
              ...boss.damage,
              [hit.playerId]: (boss.damage?.[hit.playerId] || 0) + hit.damage,
            },
          },
        };
      });
    };

    const handleCollectiveStarted = (data) => {
      if (!data?.room) return;
      setRoom({
        ...data.room,
        collectiveIsMyTurn: false,
        collectivePreviousWords: [],
      });
      setRace(null);
      setRoomMessage("");
    };

    const handleCollectiveState = (data) => {
      setRoom((currentRoom) =>
        currentRoom && currentRoom.code === data.roomCode
          ? {
              ...currentRoom,
              status: "collective",
              collective: data.collective,
              collectiveIsMyTurn: Boolean(data.isMyTurn),
              collectivePreviousWords: data.previousWords || [],
            }
          : currentRoom,
      );
    };

    const handleRoomLobby = (data) => {
      setRoom({
        ...data.room,
        countdownSeconds: null,
        finishDeadline: null,
        finishSecondsRemaining: null,
      });
      setRace(null);
    };

    const handleRoomClosed = (message) => {
      playSound("roomClosed");
      setRoom(null);
      setRace(null);
      setRoomMessage(message || "A sala foi encerrada pelo anfitrião.");
    };

    const handleDisconnect = () => {
      setRoom(null);
      setRace(null);
      setRoomMessage("Conexão perdida. Entre novamente na sala.");
    };

    socket.on("race_started", handleRaceStarted);
    socket.on("race_countdown", handleRaceCountdown);
    socket.on("update_players", handlePlayersUpdated);
    socket.on("race_timer", handleRaceTimer);
    socket.on("race_finished", handleRaceFinished);
    socket.on("boss_word", handleBossWord);
    socket.on("boss_hit", handleBossHit);
    socket.on("collective_started", handleCollectiveStarted);
    socket.on("collective_state", handleCollectiveState);
    socket.on("room_lobby", handleRoomLobby);
    socket.on("player_reconnected", handlePlayerReconnected);
    socket.on("room_closed", handleRoomClosed);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect", handleConnect);
    if (socket.connected) handleConnect();

    return () => {
      socket.off("race_started", handleRaceStarted);
      socket.off("race_countdown", handleRaceCountdown);
      socket.off("update_players", handlePlayersUpdated);
      socket.off("race_timer", handleRaceTimer);
      socket.off("race_finished", handleRaceFinished);
      socket.off("boss_word", handleBossWord);
      socket.off("boss_hit", handleBossHit);
      socket.off("collective_started", handleCollectiveStarted);
      socket.off("collective_state", handleCollectiveState);
      socket.off("room_lobby", handleRoomLobby);
      socket.off("player_reconnected", handlePlayerReconnected);
      socket.off("room_closed", handleRoomClosed);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect", handleConnect);
    };
  }, []);

  if (
    room?.gameMode === "boss" &&
    (room.status === "countdown" || room.status === "racing")
  ) {
    return (
      <BossPage
        key={`${room.code}-boss`}
        room={room}
        race={
          room.status === "racing"
            ? race || { roomCode: room.code, startTime: room.startedAt }
            : null
        }
        countdownSeconds={room.status === "countdown" ? room.countdownSeconds : null}
        onLeaveRoom={handleLeaveRoom}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (room?.status === "countdown") {
    return (
      <RacePage
        key={`${room.code}-${room.targetText || room.countdownTargetText || "countdown"}`}
        room={room}
        race={{
          roomCode: room.code,
          targetText: room.targetText,
          startTime: null,
        }}
        countdownSeconds={room.countdownSeconds}
        onLeaveRoom={handleLeaveRoom}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const activeRace =
    race ||
    (room?.status === "racing"
      ? {
          roomCode: room.code,
          targetText: room.targetText,
          startTime: room.startedAt,
        }
      : null);

  if (room?.status === "racing" && activeRace) {
    return (
      <RacePage
        key={`${room.code}-${activeRace.startTime}-${activeRace.targetText}`}
        room={room}
        race={activeRace}
        onLeaveRoom={handleLeaveRoom}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (room?.status === "collective") {
    return (
      <CollectivePage
        room={room}
        onLeaveRoom={handleLeaveRoom}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  if (room?.status === "finished") {
    return (
      <ResultsPage
        room={room}
        onLeaveRoom={handleLeaveRoom}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  return (
    <LobbyPage
      initialRoom={room}
      onRoomDataChange={handleRoomDataChange}
      onLeaveRoom={handleLeaveRoom}
      initialMessage={roomMessage}
      theme={theme}
      onToggleTheme={handleToggleTheme}
    />
  );
}

export default App;
