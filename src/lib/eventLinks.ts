// Pure helpers for deciding which recorded action to remove on undo/delete.
// Kept free of Supabase/IndexedDB imports so the rules can be unit tested.

export const GOAL_STAT_TYPES = [
  "goal",
  "ejection_shot_made",
  "five_meter_taken_made",
  "direct_shot_made",
] as const;

export function isGoalStat(statType: string | null | undefined): boolean {
  return !!statType && (GOAL_STAT_TYPES as readonly string[]).includes(statType);
}

/** A goal or assist as needed for linking, whichever store it lives in. */
export interface LinkEvent {
  /** Unique across stores, e.g. "synced:<row id>" or "queued:<queue id>". */
  key: string;
  period_id: string | null;
  game_clock_seconds: number | null;
  /** Creation time in ms: created_at for synced rows, the queue timestamp for queued ones. */
  time: number | null;
}

export interface GoalRef extends LinkEvent {
  player_id: string;
}

export interface AssistRef extends LinkEvent {
  value?: { goal_player_id?: string } | null;
}

const clockOf = (e: { game_clock_seconds: number | null }) => e.game_clock_seconds ?? 0;
const hasTime = (e: LinkEvent) => typeof e.time === "number" && !Number.isNaN(e.time);

/**
 * Pairs assists to goals one-to-one for a single scorer/period/clock slot.
 * An assist is inserted right after its goal, so it belongs to the latest
 * unpaired goal created at or before it. Without usable timestamps the lists
 * are paired in the order given (creation order).
 * Returns assist key -> goal key.
 */
export function pairAssistsToGoals(goals: GoalRef[], assists: AssistRef[]): Map<string, string> {
  const pairs = new Map<string, string>();
  const taken = new Set<string>();

  if (![...goals, ...assists].every(hasTime)) {
    assists.forEach((assist, i) => {
      if (goals[i]) pairs.set(assist.key, goals[i].key);
    });
    return pairs;
  }

  const sortedGoals = [...goals].sort((a, b) => (a.time as number) - (b.time as number));
  const sortedAssists = [...assists].sort((a, b) => (a.time as number) - (b.time as number));
  for (const assist of sortedAssists) {
    for (let i = sortedGoals.length - 1; i >= 0; i--) {
      const goal = sortedGoals[i];
      if (taken.has(goal.key) || (goal.time as number) > (assist.time as number)) continue;
      pairs.set(assist.key, goal.key);
      taken.add(goal.key);
      break;
    }
  }
  return pairs;
}

/**
 * The assist recorded for one specific goal, or null when that goal was unassisted.
 * Only assists in the goal's period, naming its scorer in value.goal_player_id and
 * carrying exactly the goal's game clock are considered, and each of them is paired
 * to at most one of the scorer's goals at that clock, so another goal's assist is
 * never returned. `goals` may omit the target (already deleted): it is added back.
 */
export function findLinkedAssist<T extends AssistRef>(
  target: GoalRef,
  goals: GoalRef[],
  assists: T[]
): T | null {
  const clock = clockOf(target);
  const sameSlot = (e: LinkEvent) => e.period_id === target.period_id && clockOf(e) === clock;

  const slotGoals = goals.filter((g) => g.player_id === target.player_id && sameSlot(g));
  if (!slotGoals.some((g) => g.key === target.key)) slotGoals.push(target);

  const candidates = assists.filter(
    (a) => sameSlot(a) && !!target.player_id && a.value?.goal_player_id === target.player_id
  );
  if (!candidates.length) return null;

  const pairs = pairAssistsToGoals(slotGoals, candidates);
  return candidates.find((a) => pairs.get(a.key) === target.key) ?? null;
}

/** The action created last, whatever store it lives in. */
export function pickMostRecent<T extends { time: number }>(
  actions: Array<T | null | undefined>
): T | null {
  let latest: T | null = null;
  for (const action of actions) {
    if (!action || Number.isNaN(action.time)) continue;
    if (!latest || action.time > latest.time) latest = action;
  }
  return latest;
}
