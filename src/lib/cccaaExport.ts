import { supabase } from "@/integrations/supabase/client";

import * as XLSX from "xlsx";

/**
 * CCCAA water polo stat sheet export.
 *
 * Mirrors the hand-written CCCAA sheet so coaches can transcribe (or upload)
 * into Presto without re-tallying. Column meanings per CCCAA:
 *   GS  = goals scored
 *   GP  = penalty (5-meter) goal
 *   SH  = shots
 *   STL = steals, TO = turnovers, ED = exclusions drawn, BLK = blocks
 *   GA  = goals against, SV = saves
 *   SF  = missed shots the goalie didn't block (opponent shots off cage)
 *   QP  = (goalie) meaning unconfirmed — left blank
 */

export type SheetRow = (string | number)[];

const GOAL_FOR_TYPES = [
  "goal",
  "ejection_shot_made",
  "five_meter_taken_made",
  "direct_shot_made",
] as const;

const PHASE_LABELS: Record<string, string> = {
  attack: "Attack",
  counter_attack: "Counter",
  xtra_man: "Xtra Man",
  center: "Center",
  five_meter: "5-Meter",
};

export function formatClock(seconds: number | null | undefined): string {
  if (seconds == null) return "";
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function periodLabel(n: number): string {
  return n <= 4 ? `${n}Q` : `OT${n - 4}`;
}

function playerLabel(p?: { first_name?: string | null; last_name?: string | null }) {
  if (!p) return "";
  return [p.first_name, p.last_name].filter(Boolean).join(" ").trim();
}

interface StatRow {
  player_id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
  [key: string]: any;
}

const n = (v: any) => Number(v || 0);

/* ------------------------------------------------------------------ *
 * Quarter-aware field / goalie split
 *
 * A player can be a field player for part of a game and go in goal for
 * another part (a stand-in goalie). Their aggregate game row credits every
 * stat to the player regardless of role, which would print the same goals in
 * both the FIELD STATS and GOALIE STATS tables. To keep the sheet honest we
 * re-tally from the raw events and attribute each event to the role the
 * player was actually in during that period.
 * ------------------------------------------------------------------ */

const GOALIE_EVENT_TYPES = new Set([
  "save",
  "five_on_six_save",
  "five_meter_save",
  "goal_against",
  "five_meter_goal_against",
  "five_on_six_goal_against",
  "five_meter_miss",
  "goalie_ex_five_meter",
]);

const SHOT_MISS_TYPES = new Set([
  "shot_miss",
  "direct_shot_miss",
  "ejection_shot_miss",
  "off_shot_miss",
]);

export interface RoleSplit {
  /** Stats accumulated while the player was in the field. */
  field: RoleTally;
  /** Stats accumulated while the player was in goal. */
  goalie: RoleTally;
  playedAnyGoalie: boolean;
  playedAnyField: boolean;
}

export interface RoleTally {
  goals: number;
  penaltyGoals: number;
  shots: number;
  steals: number;
  turnovers: number;
  exclusionsDrawn: number;
  blocks: number;
  goalsAgainst: number;
  saves: number;
}

const emptyTally = (): RoleTally => ({
  goals: 0,
  penaltyGoals: 0,
  shots: 0,
  steals: 0,
  turnovers: 0,
  exclusionsDrawn: 0,
  blocks: 0,
  goalsAgainst: 0,
  saves: 0,
});

function addEvent(t: RoleTally, statType: string) {
  if ((GOAL_FOR_TYPES as readonly string[]).includes(statType)) {
    t.goals += 1;
    t.shots += 1;
    if (statType === "five_meter_taken_made") t.penaltyGoals += 1;
  } else if (SHOT_MISS_TYPES.has(statType) || statType === "five_meter_taken_miss") {
    t.shots += 1;
  } else if (statType === "shot_on_goal") {
    t.shots += 1;
  } else if (statType === "steal" || statType === "five_on_six_steal") {
    t.steals += 1;
  } else if (statType === "turnover" || statType === "off_turnover") {
    t.turnovers += 1;
  } else if (statType === "earned_exclusion") {
    t.exclusionsDrawn += 1;
  } else if (statType === "field_block" || statType === "five_on_six_field_block") {
    t.blocks += 1;
  } else if (
    statType === "goal_against" ||
    statType === "five_meter_goal_against" ||
    statType === "five_on_six_goal_against"
  ) {
    t.goalsAgainst += 1;
  } else if (
    statType === "save" ||
    statType === "five_on_six_save" ||
    statType === "five_meter_save"
  ) {
    t.saves += 1;
  }
}

/**
 * Splits every player's events into "played the field" and "played in goal"
 * buckets, using the periods where goalie events were recorded as the marker
 * for when that player was in the cage.
 */
export function buildRoleSplits(
  events: Array<{ player_id: string; stat_type: string; period_id: string }>,
  rosterGoalies: Set<string>
): Map<string, RoleSplit> {
  // Periods (per player) where the player recorded a goalie stat.
  const goaliePeriods = new Map<string, Set<string>>();
  events.forEach((e) => {
    if (!GOALIE_EVENT_TYPES.has(e.stat_type)) return;
    if (!goaliePeriods.has(e.player_id)) goaliePeriods.set(e.player_id, new Set());
    goaliePeriods.get(e.player_id)!.add(e.period_id);
  });

  const splits = new Map<string, RoleSplit>();
  const get = (playerId: string) => {
    let s = splits.get(playerId);
    if (!s) {
      s = {
        field: emptyTally(),
        goalie: emptyTally(),
        playedAnyGoalie: false,
        playedAnyField: false,
      };
      splits.set(playerId, s);
    }
    return s;
  };

  // Rostered goalies with no goalie events still belong in the goalie table.
  rosterGoalies.forEach((id) => {
    const s = get(id);
    s.playedAnyGoalie = true;
  });
  goaliePeriods.forEach((_periods, playerId) => {
    get(playerId).playedAnyGoalie = true;
  });

  events.forEach((e) => {
    const s = get(e.player_id);
    const periods = goaliePeriods.get(e.player_id);
    const inGoalThisPeriod = periods
      ? periods.has(e.period_id)
      : rosterGoalies.has(e.player_id);
    addEvent(inGoalThisPeriod ? s.goalie : s.field, e.stat_type);
  });

  splits.forEach((s) => {
    const f = s.field;
    s.playedAnyField =
      f.goals + f.shots + f.steals + f.turnovers + f.exclusionsDrawn + f.blocks > 0;
  });

  return splits;
}

function emptySplit(): RoleSplit {
  return {
    field: emptyTally(),
    goalie: emptyTally(),
    playedAnyGoalie: false,
    playedAnyField: false,
  };
}



export interface GameSheetData {
  teamName: string;
  opponent: string;
  date: string;
  location: string;
  fieldRows: SheetRow[];
  goalieRows: SheetRow[];
  goalRows: SheetRow[];
  exclusionRows: SheetRow[];
  quarterLabels: string[];
  teamByQuarter: number[];
  oppByQuarter: number[];
  teamTotal: number;
  oppTotal: number;
}


export async function fetchGameSheet(
  gameId: string,
  teamName: string
): Promise<GameSheetData> {
  const [{ data: game }, { data: stats }, { data: periodScores }, { data: periods }] =
    await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).single(),
      supabase.from("vw_player_game_stats").select("*").eq("game_id", gameId),
      supabase
        .from("vw_period_scores_calculated")
        .select("*")
        .eq("game_id", gameId)
        .order("period_number"),
      supabase.from("periods").select("id, period_number").eq("game_id", gameId),
    ]);

  const { data: events } = await supabase
    .from("stat_events")
    .select("id, player_id, stat_type, game_clock_seconds, period_id, value, created_at")
    .eq("game_id", gameId)
    .order("created_at");

  const periodNumber = new Map<string, number>(
    (periods || []).map((p: any) => [p.id, p.period_number])
  );

  const allStats = ((stats || []) as StatRow[]).slice();
  const byPlayer = new Map<string, StatRow>(allStats.map((s) => [s.player_id, s]));

  // Split each player's work into field time and goalie time so a stand-in
  // goalie's field goals aren't printed in both tables.
  const rosterGoalies = new Set(
    allStats.filter((s) => s.is_goalie).map((s) => s.player_id)
  );
  const splits = buildRoleSplits((events || []) as any[], rosterGoalies);

  const sortByCap = (a: StatRow, b: StatRow) =>
    String(a.jersey_number).localeCompare(String(b.jersey_number), undefined, {
      numeric: true,
    });

  const fieldRows: SheetRow[] = allStats
    .filter((s) => {
      const sp = splits.get(s.player_id) ?? emptySplit();
      return !sp.playedAnyGoalie || sp.playedAnyField;
    })
    .sort(sortByCap)
    .map((s) => {
      const f = (splits.get(s.player_id) ?? emptySplit()).field;
      return [
        s.jersey_number,
        playerLabel(s),
        f.goals,
        f.penaltyGoals,
        f.shots,
        f.steals,
        f.turnovers,
        f.exclusionsDrawn,
        f.blocks,
      ];
    });

  const goalieRows: SheetRow[] = allStats
    .filter((s) => (splits.get(s.player_id) ?? emptySplit()).playedAnyGoalie)
    .sort(sortByCap)
    .map((s) => {
      const g = (splits.get(s.player_id) ?? emptySplit()).goalie;
      return [
        s.jersey_number,
        playerLabel(s),
        g.goals,
        "", // QP — meaning unconfirmed
        g.goalsAgainst,
        g.saves,
        g.goalsAgainst + g.saves, // SF — shots faced
        g.steals,
        g.turnovers,
      ];
    });





  // Goals log — our goals and opponent goals, in chronological order.
  const goalEvents = (events || []).filter(
    (e: any) =>
      (GOAL_FOR_TYPES as readonly string[]).includes(e.stat_type) ||
      ["goal_against", "five_meter_goal_against", "five_on_six_goal_against"].includes(
        e.stat_type
      )
  );

  const assistEvents = (events || []).filter((e: any) => e.stat_type === "assist");
  const usedAssists = new Set<string>();

  function assistFor(goal: any): string {
    const candidates = assistEvents.filter(
      (a: any) =>
        !usedAssists.has(a.id) &&
        a.period_id === goal.period_id &&
        a.value?.goal_player_id === goal.player_id
    );
    if (!candidates.length) return "";
    candidates.sort(
      (a: any, b: any) =>
        Math.abs(a.game_clock_seconds - goal.game_clock_seconds) -
        Math.abs(b.game_clock_seconds - goal.game_clock_seconds)
    );
    const match = candidates[0];
    usedAssists.add(match.id);
    return byPlayer.get(match.player_id)?.jersey_number ?? "";
  }

  function phaseLabel(e: any): string {
    const explicit = e.value?.phase;
    if (explicit && PHASE_LABELS[explicit]) return PHASE_LABELS[explicit];
    if (e.stat_type === "ejection_shot_made" || e.stat_type === "five_on_six_goal_against")
      return PHASE_LABELS.xtra_man;
    if (e.stat_type === "five_meter_taken_made" || e.stat_type === "five_meter_goal_against")
      return PHASE_LABELS.five_meter;
    return "";
  }

  let runningTeam = 0;
  let runningOpp = 0;
  const goalRows: SheetRow[] = goalEvents.map((e: any) => {
    const isOurs = (GOAL_FOR_TYPES as readonly string[]).includes(e.stat_type);
    if (isOurs) runningTeam += 1;
    else runningOpp += 1;
    const cap = isOurs
      ? byPlayer.get(e.player_id)?.jersey_number ?? ""
      : e.value?.opponent_cap_number ?? "";
    return [
      formatClock(e.game_clock_seconds),
      periodLabel(periodNumber.get(e.period_id) ?? 0),
      cap,
      isOurs ? teamName : game?.opponent ?? "Opponent",
      phaseLabel(e),
      isOurs ? assistFor(e) : "",
      `${runningTeam}-${runningOpp}`,
    ];
  });

  // Exclusions committed by our players.
  const exclusionRows: SheetRow[] = (events || [])
    .filter((e: any) =>
      ["major_foul_against", "double_exclusion", "five_meter_against"].includes(e.stat_type)
    )
    .map((e: any) => [
      byPlayer.get(e.player_id)?.jersey_number ?? "",
      formatClock(e.game_clock_seconds),
      periodLabel(periodNumber.get(e.period_id) ?? 0),
    ]);

  // Score by quarter (deltas from the cumulative view).
  const quarterLabels: string[] = [];
  const teamByQuarter: number[] = [];
  const oppByQuarter: number[] = [];
  let prevT = 0;
  let prevO = 0;
  (periodScores || []).forEach((ps: any) => {
    quarterLabels.push(periodLabel(ps.period_number));
    teamByQuarter.push((ps.team_score || 0) - prevT);
    oppByQuarter.push((ps.opponent_score || 0) - prevO);
    prevT = ps.team_score || 0;
    prevO = ps.opponent_score || 0;
  });

  return {
    teamName,
    opponent: game?.opponent ?? "",
    date: game?.date ?? "",
    location: game?.location ?? "",
    fieldRows,
    goalieRows,
    goalRows,
    exclusionRows,
    quarterLabels,
    teamByQuarter,
    oppByQuarter,
    teamTotal: prevT,
    oppTotal: prevO,

  };
}

/** Builds the CCCAA sheet as a grid of rows. */
export function buildCccaaRows(d: GameSheetData): SheetRow[] {
  const rows: SheetRow[] = [];

  rows.push([d.teamName, "vs", d.opponent, "", "DATE:", d.date, "LOCATION:", d.location]);
  rows.push([]);
  rows.push(["FIELD STATS"]);
  rows.push(["NO", "PLAYER", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"]);
  d.fieldRows.forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(["GOALIE STATS"]);
  rows.push(["NO", "PLAYER", "GS", "QP", "GA", "SV", "SF", "STL", "TO"]);
  d.goalieRows.forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(["GOALS"]);
  rows.push(["TIME", "QTR", "#", "TEAM", "TYPE", "AST", "SCORE"]);
  d.goalRows.forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(["EXCLUSIONS"]);
  rows.push(["#", "TIME", "Q"]);
  d.exclusionRows.forEach((r) => rows.push(r));
  rows.push([]);
  rows.push(["SCORE BY QUARTER"]);
  rows.push(["TEAM", ...d.quarterLabels, "TOTAL"]);
  rows.push([d.teamName, ...d.teamByQuarter, d.teamTotal]);
  rows.push([d.opponent || "Opponent", ...d.oppByQuarter, d.oppTotal]);

  return rows;
}

/** Season cumulative totals (field + goalie) across the given games. */
export async function fetchSeasonSheet(
  gameIds: string[],
  teamName: string
): Promise<SheetRow[]> {
  if (!gameIds.length) return [];

  const [{ data: stats }, { data: events }] = await Promise.all([
    supabase.from("vw_player_game_stats").select("*").in("game_id", gameIds),
    supabase
      .from("stat_events")
      .select("player_id, stat_type, period_id")
      .in("game_id", gameIds),
  ]);

  const totals = new Map<string, StatRow & { games: number }>();
  ((stats || []) as StatRow[]).forEach((s) => {
    const existing = totals.get(s.player_id);
    if (!existing) {
      totals.set(s.player_id, { ...s, games: 1 });
      return;
    }
    Object.keys(s).forEach((k) => {
      if (typeof s[k] === "number") existing[k] = n(existing[k]) + n(s[k]);
    });
    existing.games += 1;
  });

  const all = Array.from(totals.values()).sort((a, b) =>
    String(a.jersey_number).localeCompare(String(b.jersey_number), undefined, {
      numeric: true,
    })
  );

  const rosterGoalies = new Set(all.filter((s) => s.is_goalie).map((s) => s.player_id));
  const splits = buildRoleSplits((events || []) as any[], rosterGoalies);

  const rows: SheetRow[] = [];
  rows.push([teamName, "SEASON TOTALS", `${gameIds.length} games`]);
  rows.push([]);
  rows.push(["FIELD STATS"]);
  rows.push(["NO", "PLAYER", "GAMES", "GS", "GP", "SH", "STL", "TO", "ED", "BLK"]);
  all
    .filter((s) => {
      const sp = splits.get(s.player_id) ?? emptySplit();
      return !sp.playedAnyGoalie || sp.playedAnyField;
    })
    .forEach((s) => {
      const f = (splits.get(s.player_id) ?? emptySplit()).field;
      rows.push([
        s.jersey_number,
        playerLabel(s),
        s.games,
        f.goals,
        f.penaltyGoals,
        f.shots,
        f.steals,
        f.turnovers,
        f.exclusionsDrawn,
        f.blocks,
      ]);
    });
  rows.push([]);
  rows.push(["GOALIE STATS"]);
  rows.push(["NO", "PLAYER", "GAMES", "GS", "QP", "GA", "SV", "SF", "STL", "TO"]);
  all
    .filter((s) => (splits.get(s.player_id) ?? emptySplit()).playedAnyGoalie)
    .forEach((s) => {
      const g = (splits.get(s.player_id) ?? emptySplit()).goalie;
      rows.push([
        s.jersey_number,
        playerLabel(s),
        s.games,
        g.goals,
        "",
        g.goalsAgainst,
        g.saves,
        g.goalsAgainst + g.saves,
        g.steals,
        g.turnovers,
      ]);
    });


  return rows;
}

export function rowsToCsv(rows: SheetRow[]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value = cell == null ? "" : String(cell);
          return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        })
        .join(",")
    )
    .join("\r\n");
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadCsv(rows: SheetRow[], filename: string) {
  triggerDownload(new Blob([rowsToCsv(rows)], { type: "text/csv;charset=utf-8;" }), filename);
}

export function downloadXlsx(rows: SheetRow[], filename: string, sheetName = "Stats") {
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const out = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  triggerDownload(
    new Blob([out], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename
  );
}

export function safeFilename(input: string): string {
  return input.replace(/[^a-z0-9\-_]+/gi, "_").replace(/^_+|_+$/g, "");
}
