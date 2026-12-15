import type { Candidate, Vote } from "./types";

export function tally(candidates: Candidate[], votes: Vote[]): { ref: string; count: number; leader: boolean }[] {
  const byGuest = new Map<string, string>();
  for (const v of votes) byGuest.set(v.guest, v.ref);
  const counts = new Map(candidates.map((c) => [c.ref, 0]));
  for (const ref of byGuest.values()) if (counts.has(ref)) counts.set(ref, counts.get(ref)! + 1);
  const max = Math.max(0, ...counts.values());
  return candidates
    .map((c) => ({ ref: c.ref, count: counts.get(c.ref)!, leader: max > 0 && counts.get(c.ref) === max }))
    .sort((a, b) => b.count - a.count);
}
