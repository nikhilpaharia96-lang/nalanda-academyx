// Relay detector. A student who is not in the room can only answer after someone inside forwards the code, so
// they tend to submit a few seconds AFTER the same friend, session after session. Seats make friends submit in a row
// too, so this is a hint for the teacher's spot check, never proof and never an automatic penalty.

export interface Submission { studentId: string; atMs: number }
export interface FollowPair { follower: string; leader: string; sessions: number }

/**
 * `sessions` = for each past session, the first-check submissions. For every student we look at who submitted
 * immediately before them. Gaps under `minGapMs` are ignored (two people reading the same board together).
 */
export function findFollowPairs(sessions: Submission[][], opts: { windowMs?: number; minGapMs?: number; minSessions?: number } = {}): FollowPair[] {
  const windowMs = opts.windowMs ?? 25_000;
  const minGapMs = opts.minGapMs ?? 3_000;
  const minSessions = opts.minSessions ?? 4;
  const counts = new Map<string, number>();
  for (const subs of sessions) {
    const sorted = [...subs].sort((a, b) => a.atMs - b.atMs);
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].atMs - sorted[i - 1].atMs;
      if (gap < minGapMs || gap > windowMs) continue;
      const key = `${sorted[i].studentId}>${sorted[i - 1].studentId}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= minSessions)
    .map(([k, n]) => { const [follower, leader] = k.split(">"); return { follower, leader, sessions: n }; })
    .sort((a, b) => b.sessions - a.sessions);
}
