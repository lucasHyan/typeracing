import { useEffect, useRef, useState } from "react";
import socket from "../services/socket";
import { playSound } from "../services/sound.js";
import { getRandomRaceText, playersById } from "../utils/gamePresentation";
import { getPlayerId, resetPlayerId } from "../utils/playerIdentity";
import { getBossWordPool } from "../utils/boss.js";
import LobbyEntry from "./lobby/LobbyEntry";
import { COLOR_PRESETS } from "./lobby/constants";
import WaitingRoom from "./lobby/WaitingRoom";
import JoinFromLink from "./lobby/JoinFromLink";
import SpeedTest from "./SpeedTest.jsx";
import Training from "./Training.jsx";

function ToastAlert({ message, onClose }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-lg bg-red-600 px-4 py-3 text-sm font-medium text-white shadow-xl"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-1 text-white/80 hover:bg-white/20 hover:text-white"
        aria-label="Fechar mensagem"
      >
        ✕
      </button>
    </div>
  );
}

export default function Lobby({
  initialRoom = null,
  onRoomDataChange,
  onLeaveRoom,
  initialMessage = "",
  theme = "light",
  onToggleTheme,
}) {
  const roomCodeFromLink =
    new URLSearchParams(window.location.search).get("roomCode")?.trim() || "";
  const [playerName, setPlayerName] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState(() =>
    roomCodeFromLink.toUpperCase(),
  );
  const [currentRoom, setCurrentRoom] = useState(initialRoom);
  const [soloMode, setSoloMode] = useState(null);
  const [errorMessage, setErrorMessage] = useState(initialMessage);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [roomLinkCopied, setRoomLinkCopied] = useState(false);
  const [inviteCode, setInviteCode] = useState(() => {
    const code = roomCodeFromLink.toUpperCase();
    return code.length === 5 ? code : "";
  });
  const currentRoomRef = useRef(initialRoom);
  const isInviteScreen = Boolean(inviteCode) && !currentRoom;

  const clearInviteLink = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("roomCode")) {
      url.searchParams.delete("roomCode");
      window.history.replaceState(null, "", url.toString());
    }
    setInviteCode("");
  };
  const clearInviteLinkRef = useRef(clearInviteLink);

  useEffect(() => {
    const setRoom = (room) => {
      currentRoomRef.current = room;
      setCurrentRoom(room);
      onRoomDataChange?.(room);
    };

    const handleRoomCreated = ({ roomCode, room }) => {
      clearInviteLinkRef.current();
      setRoom(room || { code: roomCode });
      setErrorMessage("");
      setIsSubmitting(false);
      setRoomLinkCopied(false);
    };

    const handleRoomJoined = ({ roomCode, room }) => {
      playSound("joinedRoom");
      clearInviteLinkRef.current();
      setRoom(room || { code: roomCode });
      setErrorMessage("");
      setIsSubmitting(false);
      setRoomLinkCopied(false);
    };

    const handlePlayerReconnected = ({ room }) => {
      if (room) setRoom(room);
    };

    const handlePlayerJoined = ({ room }) => {
      if (room) setRoom(room);
    };

    const handlePlayersUpdated = ({ players, room }) => {
      if (Array.isArray(players)) {
        const currentRoom = currentRoomRef.current;
        if (!currentRoom) return;
        setRoom({ ...currentRoom, players: playersById(players) });
        return;
      }

      if (room) setRoom(room);
    };

    const handleError = (message) => {
      playSound("error");
      setErrorMessage(
        typeof message === "string" ? message : "Ocorreu um erro inesperado.",
      );
      setIsSubmitting(false);
    };

    const handleConnect = () => setIsConnected(true);
    const handleDisconnect = () => {
      setIsConnected(false);
      setIsSubmitting(false);
      setRoom(null);
      setErrorMessage("Conexão perdida. Entre novamente na sala.");
    };
    const handleConnectError = () => {
      setIsConnected(false);
      setIsSubmitting(false);
      setErrorMessage("Não foi possível conectar ao servidor da sala.");
    };
    const handleRoomClosed = (message) => {
      setRoom(null);
      setErrorMessage(message || "A sala foi encerrada pelo dono da sala.");
    };
    const handlePlayerKicked = (message) => {
      playSound("roomClosed");
      resetPlayerId();
      setRoom(null);
      setRoomCodeInput("");
      setRoomLinkCopied(false);
      setErrorMessage(message || "Você foi removido da sala pelo organizador.");
    };

    socket.on("room_created", handleRoomCreated);
    socket.on("joined_successfully", handleRoomJoined);
    socket.on("player_reconnected", handlePlayerReconnected);
    socket.on("player_joined", handlePlayerJoined);
    socket.on("update_players", handlePlayersUpdated);
    socket.on("player_customization_updated", handlePlayerJoined);
    socket.on("room_difficulty_updated", handlePlayerJoined);
    socket.on("host_mode_updated", handlePlayerJoined);
    socket.on("game_mode_updated", handlePlayerJoined);
    socket.on("teams_updated", handlePlayerJoined);
    socket.on("room_text_updated", handlePlayerJoined);
    socket.on("error_message", handleError);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("room_closed", handleRoomClosed);
    socket.on("player_kicked", handlePlayerKicked);
    socket.on("room_lock_updated", handlePlayerJoined);
    socket.on("race_reactions_updated", handlePlayerJoined);
    socket.on("ghost_updated", handlePlayerJoined);
    if (socket.connected) handleConnect();

    return () => {
      socket.off("room_created", handleRoomCreated);
      socket.off("joined_successfully", handleRoomJoined);
      socket.off("player_reconnected", handlePlayerReconnected);
      socket.off("player_joined", handlePlayerJoined);
      socket.off("update_players", handlePlayersUpdated);
      socket.off("player_customization_updated", handlePlayerJoined);
      socket.off("room_difficulty_updated", handlePlayerJoined);
      socket.off("host_mode_updated", handlePlayerJoined);
      socket.off("game_mode_updated", handlePlayerJoined);
      socket.off("teams_updated", handlePlayerJoined);
      socket.off("room_text_updated", handlePlayerJoined);
      socket.off("error_message", handleError);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("room_closed", handleRoomClosed);
      socket.off("player_kicked", handlePlayerKicked);
      socket.off("room_lock_updated", handlePlayerJoined);
      socket.off("race_reactions_updated", handlePlayerJoined);
      socket.off("ghost_updated", handlePlayerJoined);
    };
  }, [onRoomDataChange]);

  useEffect(() => {
    if (!errorMessage || isInviteScreen) return undefined;
    const timeoutId = setTimeout(() => setErrorMessage(""), 4500);
    return () => clearTimeout(timeoutId);
  }, [errorMessage, isInviteScreen]);

  const handleCreateRoom = () => {
    const name = playerName.trim();
    if (!name) {
      setErrorMessage("Informe seu apelido para criar uma sala.");
      return;
    }
    if (!isConnected || isSubmitting) return;

    setIsSubmitting(true);
    socket.emit("create_room", {
      playerId: getPlayerId(),
      playerName: name,
      targetText: getRandomRaceText("Iniciante"),
      carColor: COLOR_PRESETS[0].value,
    });
  };

  const handleJoinRoom = (event) => {
    event.preventDefault();
    const name = playerName.trim();
    const roomCode = roomCodeInput.trim().toUpperCase();

    if (!name) {
      setErrorMessage("Informe seu apelido para entrar na sala.");
      return;
    }
    if (roomCode.length !== 5) {
      setErrorMessage("O código da sala deve conter exatamente 5 caracteres.");
      return;
    }
    if (!isConnected || isSubmitting) return;

    setErrorMessage("");
    setIsSubmitting(true);
    socket.emit("join_room", {
      roomCode,
      playerId: getPlayerId(),
      playerName: name,
      carColor: COLOR_PRESETS[1].value,
    });
  };

  const handleCustomizationChange = (customization) => {
    if (!currentRoom?.code) return;
    playSound("select");
    const playerId = getPlayerId();
    const currentPlayer = currentRoom.players?.[playerId];
    if (currentPlayer) {
      const nextRoom = {
        ...currentRoom,
        players: {
          ...currentRoom.players,
          [playerId]: { ...currentPlayer, ...customization },
        },
      };
      currentRoomRef.current = nextRoom;
      setCurrentRoom(nextRoom);
      onRoomDataChange?.(nextRoom);
    }
    socket.emit("update_player_customization", {
      roomCode: currentRoom.code,
      ...customization,
    });
  };

  const handleCopyRoomLink = async () => {
    if (!currentRoom?.code) return;

    const roomUrl = new URL(window.location.href);
    roomUrl.search = "";
    roomUrl.hash = "";
    roomUrl.searchParams.set("roomCode", currentRoom.code);

    try {
      await navigator.clipboard.writeText(roomUrl.toString());
      setRoomLinkCopied(true);
      setErrorMessage("");
      playSound("confirm");
    } catch {
      setRoomLinkCopied(false);
      setErrorMessage(
        `Não foi possível copiar o link. Compartilhe o código ${currentRoom.code}.`,
      );
    }
  };

  const handleStartRace = () => {
    if (!currentRoom?.code) return;
    socket.emit("start_race", {
      roomCode: currentRoom.code,
      targetText: currentRoom.targetText || getRandomRaceText(currentRoom.difficulty),
      ...(currentRoom.gameMode === "boss"
        ? { bossWords: getBossWordPool(currentRoom) }
        : {}),
    });
  };

  const handleLeaveRoom = () => {
    currentRoomRef.current = null;
    setCurrentRoom(null);
    setRoomLinkCopied(false);
    onLeaveRoom?.();
  };

  const handleRoomTextChange = (text) => {
    if (!currentRoom?.code) return;
    socket.emit("update_room_text", {
      roomCode: currentRoom.code,
      targetText: text,
    });
  };

  const handleGameModeChange = (changes) => {
    if (!currentRoom?.code) return;
    playSound("select");
    socket.emit("update_game_mode", { roomCode: currentRoom.code, ...changes });
  };

  const handleKickPlayer = (player) => {
    if (!currentRoom?.code || !player) return;
    if (!window.confirm(`Remover ${player.name} da sala?`)) return;
    playSound("leave");
    socket.emit("kick_player", {
      roomCode: currentRoom.code,
      playerId: player.id,
    });
  };

  const handleGhostChange = (changes) => {
    if (!currentRoom?.code) return;
    playSound("select");
    socket.emit("update_ghost", { roomCode: currentRoom.code, ...changes });
  };

  const handleToggleRaceReactions = () => {
    if (!currentRoom?.code) return;
    playSound("toggle");
    socket.emit("update_race_reactions", {
      roomCode: currentRoom.code,
      enabled: currentRoom.raceReactionsEnabled === false,
    });
  };

  const handleToggleRoomLock = () => {
    if (!currentRoom?.code) return;
    playSound("toggle");
    socket.emit("update_room_lock", {
      roomCode: currentRoom.code,
      locked: !currentRoom.isLocked,
    });
  };

  const handleShuffleTeams = () => {
    if (!currentRoom?.code) return;
    playSound("select");
    socket.emit("shuffle_teams", { roomCode: currentRoom.code });
  };

  const handleSetPlayerTeam = (playerId, team) => {
    if (!currentRoom?.code) return;
    playSound("select");
    socket.emit("set_player_team", { roomCode: currentRoom.code, playerId, team });
  };

  const handleHostModeChange = (mode) => {
    if (!currentRoom?.code) return;
    playSound("select");
    socket.emit("update_host_mode", { roomCode: currentRoom.code, mode });
  };

  const handleDifficultyChange = (difficulty) => {
    if (!currentRoom?.code) return;
    socket.emit("update_room_difficulty", {
      roomCode: currentRoom.code,
      difficulty,
      targetText: getRandomRaceText(difficulty, currentRoom.targetText),
    });
  };

  const soloScreenProps = {
    isConnected,
    theme,
    onToggleTheme,
    onExit: () => {
      playSound("leave");
      setSoloMode(null);
    },
  };

  return (
    <>
      {!isInviteScreen && (
        <ToastAlert message={errorMessage} onClose={() => setErrorMessage("")} />
      )}
      {currentRoom ? (
        <WaitingRoom
          room={currentRoom}
          playerId={getPlayerId()}
          isConnected={isConnected}
          onStartRace={handleStartRace}
          onCustomizationChange={handleCustomizationChange}
          onDifficultyChange={handleDifficultyChange}
          onHostModeChange={handleHostModeChange}
          onGameModeChange={handleGameModeChange}
          onShuffleTeams={handleShuffleTeams}
          onKickPlayer={handleKickPlayer}
          onToggleRoomLock={handleToggleRoomLock}
          onToggleRaceReactions={handleToggleRaceReactions}
          onGhostChange={handleGhostChange}
          onSetPlayerTeam={handleSetPlayerTeam}
          onRoomTextChange={handleRoomTextChange}
          onLeaveRoom={handleLeaveRoom}
          onCopyRoomLink={handleCopyRoomLink}
          roomLinkCopied={roomLinkCopied}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      ) : soloMode === "training" && !isInviteScreen ? (
        <Training {...soloScreenProps} />
      ) : soloMode === "speed" && !isInviteScreen ? (
        <SpeedTest {...soloScreenProps} />
      ) : isInviteScreen ? (
        <JoinFromLink
          roomCode={inviteCode}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          onJoinRoom={handleJoinRoom}
          isBusy={!isConnected || isSubmitting}
          isConnected={isConnected}
          errorMessage={errorMessage}
          onGoHome={() => {
            clearInviteLink();
            setErrorMessage("");
          }}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      ) : (
        <LobbyEntry
          playerName={playerName}
          roomCode={roomCodeInput}
          isRoomCodeFromLink={Boolean(roomCodeFromLink)}
          isBusy={!isConnected || isSubmitting}
          isConnected={isConnected}
          onPlayerNameChange={setPlayerName}
          onRoomCodeChange={setRoomCodeInput}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenSpeedTest={() => {
            playSound("click");
            setSoloMode("speed");
          }}
          onOpenTraining={() => {
            playSound("click");
            setSoloMode("training");
          }}
          theme={theme}
          onToggleTheme={onToggleTheme}
        />
      )}
    </>
  );
}
