import type { Assignment, ExclusionRule, Participant } from '../types';

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const array = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let value: number;
  do {
    crypto.getRandomValues(array);
    value = array[0];
  } while (value >= limit);
  return value % maxExclusive;
}

export function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

export function generatePin(): string {
  const num = secureRandomInt(10000);
  return String(num).padStart(4, '0');
}

export function generateSeedTag(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tag = 'XMAS-';
  for (let i = 0; i < 4; i++) {
    tag += chars[secureRandomInt(chars.length)];
  }
  return tag;
}

export interface SolveOutcome {
  ok: true;
  assignments: Assignment[];
}

export interface SolveError {
  ok: false;
  reason: string;
}

function buildBlockedMap(
  participants: Participant[],
  exclusions: ExclusionRule[]
): Map<string, Set<string>> {
  const validIds = new Set(participants.map((p) => p.id));
  const blocked = new Map<string, Set<string>>();
  for (const p of participants) {
    blocked.set(p.id, new Set([p.id])); // never match self
  }
  for (const rule of exclusions) {
    if (validIds.has(rule.fromId) && validIds.has(rule.toId)) {
      blocked.get(rule.fromId)?.add(rule.toId);
    }
  }
  return blocked;
}

export function verifyAssignments(
  participants: Participant[],
  exclusions: ExclusionRule[],
  assignments: Assignment[]
): boolean {
  const ids = participants.map((p) => p.id);
  const idSet = new Set(ids);
  if (assignments.length !== ids.length) return false;

  const blocked = buildBlockedMap(participants, exclusions);
  const seenGivers = new Set<string>();
  const seenReceivers = new Set<string>();

  for (const pair of assignments) {
    if (!idSet.has(pair.giverId) || !idSet.has(pair.receiverId)) return false;
    if (seenGivers.has(pair.giverId) || seenReceivers.has(pair.receiverId)) return false;
    if (blocked.get(pair.giverId)?.has(pair.receiverId)) return false;
    seenGivers.add(pair.giverId);
    seenReceivers.add(pair.receiverId);
  }
  return true;
}

/**
 * Computes a fair, randomized Secret Santa assignment respecting self-exclusion
 * and any custom no-match rules. Uses exact derangement rejection sampling
 * when unconstrained, and randomized MRV backtracking when rules are present.
 */
export function solveSecretSanta(
  participants: Participant[],
  exclusions: ExclusionRule[]
): SolveOutcome | SolveError {
  const n = participants.length;
  if (n < 3) {
    return {
      ok: false,
      reason: 'Add at least 3 participants so nobody immediately guesses who drew them.',
    };
  }

  const ids = participants.map((p) => p.id);
  const nameById = new Map(participants.map((p) => [p.id, p.name]));
  const blocked = buildBlockedMap(participants, exclusions);
  const activeExclusions = exclusions.filter(
    (e) =>
      e.fromId !== e.toId &&
      blocked.has(e.fromId) &&
      blocked.has(e.toId)
  );

  // Fast exact uniform derangement when there are no custom rules
  if (activeExclusions.length === 0) {
    const receivers = [...ids];
    for (let attempt = 0; attempt < 200; attempt++) {
      shuffleInPlace(receivers);
      if (ids.every((id, i) => receivers[i] !== id)) {
        const assignments = ids.map((giverId, i) => ({
          giverId,
          receiverId: receivers[i],
        }));
        if (verifyAssignments(participants, exclusions, assignments)) {
          return { ok: true, assignments };
        }
      }
    }
    // Guaranteed fallback: single random cycle (Sattolo)
    const cycle = shuffleInPlace([...ids]);
    const assignments = cycle.map((giverId, i) => ({
      giverId,
      receiverId: cycle[(i + 1) % n],
    }));
    return { ok: true, assignments };
  }

  // Pre-check obvious dead ends
  for (const giverId of ids) {
    const allowedCount = ids.filter((r) => !blocked.get(giverId)?.has(r)).length;
    if (allowedCount === 0) {
      return {
        ok: false,
        reason: `${nameById.get(giverId) ?? 'Someone'} has no eligible giftees left. Remove at least one of their no-match rules.`,
      };
    }
  }
  for (const receiverId of ids) {
    const inboundCount = ids.filter((g) => !blocked.get(g)?.has(receiverId)).length;
    if (inboundCount === 0) {
      return {
        ok: false,
        reason: `Nobody is allowed to draw ${nameById.get(receiverId) ?? 'someone'}. Relax a no-match rule targeting them.`,
      };
    }
  }

  // Randomized MRV backtracking with step cap so impossible graphs fail cleanly
  const usedReceivers = new Set<string>();
  const assigned = new Map<string, string>();
  const unassignedGivers = new Set<string>(ids);
  let steps = 0;
  const maxSteps = 60_000;

  function backtrack(): boolean {
    if (unassignedGivers.size === 0) return true;
    steps++;
    if (steps > maxSteps) return false;

    // Pick unassigned giver with fewest remaining valid receivers (MRV)
    let chosenGiver: string | null = null;
    let bestCandidates: string[] = [];

    for (const g of unassignedGivers) {
      const blockedSet = blocked.get(g)!;
      const candidates = ids.filter(
        (r) => !usedReceivers.has(r) && !blockedSet.has(r)
      );
      if (candidates.length === 0) return false;
      if (chosenGiver === null || candidates.length < bestCandidates.length) {
        chosenGiver = g;
        bestCandidates = candidates;
      }
    }

    if (chosenGiver === null) return false;

    shuffleInPlace(bestCandidates);
    unassignedGivers.delete(chosenGiver);

    for (const r of bestCandidates) {
      assigned.set(chosenGiver, r);
      usedReceivers.add(r);
      if (backtrack()) return true;
      usedReceivers.delete(r);
      assigned.delete(chosenGiver);
    }

    unassignedGivers.add(chosenGiver);
    return false;
  }

  if (!backtrack()) {
    return {
      ok: false,
      reason:
        'No valid Secret Santa pairing works with those no-match rules. Remove one or two rules and shuffle again!',
    };
  }

  const assignments: Assignment[] = ids.map((giverId) => ({
    giverId,
    receiverId: assigned.get(giverId)!,
  }));

  if (!verifyAssignments(participants, exclusions, assignments)) {
    return {
      ok: false,
      reason: 'Could not verify pairings. Please try shuffling again.',
    };
  }

  return { ok: true, assignments };
}
