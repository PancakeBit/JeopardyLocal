// Winner/ranking helpers shared by every finished screen.

export function winnerText(teams) {
  const entries = Object.entries(teams);
  if (!entries.length) return 'Game over';
  const top = Math.max(...entries.map(([, t]) => t.score));
  const winners = entries.filter(([, t]) => t.score === top).map(([, t]) => t.name);
  return winners.length > 1 ? `Tie: ${winners.join(' & ')}` : `${winners[0]} wins!`;
}

export function winningTeamIds(teams) {
  const entries = Object.entries(teams);
  if (!entries.length) return [];
  const top = Math.max(...entries.map(([, t]) => t.score));
  return entries.filter(([, t]) => t.score === top).map(([id]) => id);
}

export function rankedTeams(teams) {
  return Object.entries(teams)
    .map(([id, t]) => ({ id, ...t }))
    .sort((a, b) => b.score - a.score);
}
