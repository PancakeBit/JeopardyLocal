// Pure diff of two consecutive room:update snapshots into semantic events.
// Single source for both the sound layer and the motion layer, so audio and
// visuals always fire off the same transition (DESIGN.md §14).
//
// Event types:
//   board:intro            intro -> playing (build the board)
//   win                    -> finished
//   clue:open              active appeared
//   clue:close             active cleared without a score increase
//   correct                active cleared with a score increase
//   buzz                   phase buzzing -> answering   { socketId }
//   timeup                 timeExpired flipped true
//   wrong                  lockedOutTeamIds grew        { teamId }
//   reveal                 revealed flipped true
//   join                   new contestant name in lobby { name }
//   score                  team score changed           { teamId, delta, score }

export function diffState(prev, next) {
  if (!prev || !next) return [];
  const events = [];

  if (prev.state === 'intro' && next.state === 'playing') events.push({ type: 'board:intro' });
  if (prev.state !== 'finished' && next.state === 'finished') events.push({ type: 'win' });

  const a = next.active;
  const pa = prev.active;

  if (a && !pa) events.push({ type: 'clue:open' });

  if (a && pa) {
    if (a.phase === 'answering' && pa.phase !== 'answering') {
      events.push({ type: 'buzz', socketId: a.buzzedSocketId });
    }
    if (a.timeExpired && !pa.timeExpired) events.push({ type: 'timeup' });
    if (a.lockedOutTeamIds.length > pa.lockedOutTeamIds.length) {
      const teamId = a.lockedOutTeamIds.find((t) => !pa.lockedOutTeamIds.includes(t));
      events.push({ type: 'wrong', teamId });
    }
    if (a.revealed && !pa.revealed) events.push({ type: 'reveal' });
    // Format free pass: answering ended, buzzers reopened, but nobody was
    // locked out and no reveal happened (game.js judge('format') path).
    if (
      pa.phase === 'answering' &&
      a.phase === 'buzzing' &&
      a.lockedOutTeamIds.length === pa.lockedOutTeamIds.length &&
      !a.revealed
    ) {
      events.push({ type: 'format', socketId: pa.buzzedSocketId });
    }
  }

  if (!a && pa && prev.state === 'playing' && next.state !== 'finished') {
    const scored = Object.keys(next.teams).some(
      (id) => prev.teams[id] && next.teams[id].score > prev.teams[id].score
    );
    events.push({ type: scored ? 'correct' : 'clue:close' });
  }

  if (next.state === 'lobby' && prev.state === 'lobby') {
    const prevNames = new Set(Object.values(prev.contestants).map((c) => c.name));
    for (const c of Object.values(next.contestants)) {
      if (!prevNames.has(c.name)) events.push({ type: 'join', name: c.name });
    }
  }

  for (const [teamId, team] of Object.entries(next.teams)) {
    const before = prev.teams[teamId];
    if (before && team.score !== before.score) {
      events.push({ type: 'score', teamId, delta: team.score - before.score, score: team.score });
    }
  }

  return events;
}
