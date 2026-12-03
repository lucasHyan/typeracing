export const TEAMS = {
  orange: {
    id: "orange",
    name: "Time Laranja",
    color: "#FF6B2B",
    softClass: "bg-[#FFE4D4] text-[#9A3412] dark:bg-[#3A2A22] dark:text-[#FFB48F]",
    borderClass: "border-[#FF6B2B]",
  },
  blue: {
    id: "blue",
    name: "Time Azul",
    color: "#00A8E8",
    softClass: "bg-[#E0F2FE] text-[#075985] dark:bg-[#0C2A3A] dark:text-[#7DD3FC]",
    borderClass: "border-[#00A8E8]",
  },
};

export const TEAM_IDS = Object.keys(TEAMS);

export function getTeamStandings(players = []) {
  return TEAM_IDS.map((teamId) => {
    const members = players.filter((player) => player.team === teamId);
    const averageProgress = members.length
      ? Math.round(
          members.reduce((sum, player) => sum + (player.progress || 0), 0) /
            members.length,
        )
      : 0;
    return { ...TEAMS[teamId], members, averageProgress };
  });
}
