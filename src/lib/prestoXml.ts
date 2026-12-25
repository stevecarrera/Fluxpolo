import { playedGoalie } from "@/lib/goalie";
import { supabase } from "@/integrations/supabase/client";
import { formatClock, safeFilename } from "@/lib/cccaaExport";

/**
 * Presto Sports / StatCrew water polo box score (<wpgame>) XML export.
 *
 * Presto does not accept CSV for stats — box scores must be uploaded as XML
 * (or JSON) game files. This builds the <wpgame> document from FLUX data.
 */

type Any = Record<string, any>;

const n = (v: any) => Number(v || 0);

function esc(v: any): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attrs(o: Record<string, string | number>): string {
  return Object.entries(o)
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(" ");
}

/** Presto team codes are short uppercase identifiers derived from the name. */
function teamCode(name: string): string {
  return (name || "TEAM").toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 8).trim();
}

function usDate(iso?: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("T")[0].split("-");
  if (!y || !m || !d) return iso;
  return `${Number(m)}/${Number(d)}/${y}`;
}

function checkName(first?: string | null, last?: string | null): string {
  return [last, first].filter(Boolean).join(",");
}

function fullName(first?: string | null, last?: string | null): string {
  return [first, last].filter(Boolean).join(" ").trim();
}

const GOAL_FOR_TYPES = [
  "goal",
  "ejection_shot_made",
  "five_meter_taken_made",
  "direct_shot_made",
];

const GOAL_AGAINST_TYPES = [
  "goal_against",
  "five_meter_goal_against",
  "five_on_six_goal_against",
];

function shotsFor(s: Any): number {
  return (
    n(s.goals) +
    n(s.shot_on_goal) +
    n(s.shot_miss) +
    n(s.post_bar) +
    n(s.five_meter_taken_made) +
    n(s.five_meter_taken_miss) +
    n(s.ejection_shot_made) +
    n(s.ejection_shot_miss) +
    n(s.direct_shot_made) +
    n(s.direct_shot_miss)
  );
}

function goalsFor(s: Any): number {
  return (
    n(s.goals) +
    n(s.ejection_shot_made) +
    n(s.five_meter_taken_made) +
    n(s.direct_shot_made)
  );
}

export interface PrestoOptions {
  /** Is the FLUX team the home team? Defaults to true. */
  isHome?: boolean;
}

export async function buildPrestoGameXml(
  gameId: string,
  teamName: string,
  options: PrestoOptions = {}
): Promise<string> {
  const isHome = options.isHome !== false;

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
    (periods || []).map((p: Any) => [p.id, p.period_number])
  );

  const rows = ((stats || []) as Any[]).slice().sort((a, b) =>
    String(a.jersey_number).localeCompare(String(b.jersey_number), undefined, {
      numeric: true,
    })
  );
  const byPlayer = new Map<string, Any>(rows.map((s) => [s.player_id, s]));

  // Counts that only exist as raw events.
  const counts = new Map<string, Record<string, number>>();
  const bump = (playerId: string, key: string) => {
    if (!playerId) return;
    const c = counts.get(playerId) || {};
    c[key] = (c[key] || 0) + 1;
    counts.set(playerId, c);
  };
  (events || []).forEach((e: Any) => {
    if (e.stat_type === "earned_exclusion") bump(e.player_id, "ed");
    if (e.stat_type === "misconduct") bump(e.player_id, "misconducts");
    if (e.stat_type === "brutality") bump(e.player_id, "brutalities");
    if (e.stat_type === "major_foul_against" || e.stat_type === "double_exclusion")
      bump(e.player_id, "ejections");
    if (e.stat_type === "assist") bump(e.player_id, "assists");
  });
  const c = (id: string, k: string) => counts.get(id)?.[k] || 0;

  // Linescore
  const teamPrds: number[] = [];
  const oppPrds: number[] = [];
  let prevT = 0;
  let prevO = 0;
  (periodScores || []).forEach((ps: Any) => {
    teamPrds.push((ps.team_score || 0) - prevT);
    oppPrds.push((ps.opponent_score || 0) - prevO);
    prevT = ps.team_score || 0;
    prevO = ps.opponent_score || 0;
  });
  const teamTotal = prevT;
  const oppTotal = prevO;

  const opponent = game?.opponent || "Opponent";
  const homeName = isHome ? teamName : opponent;
  const visName = isHome ? opponent : teamName;
  const ourVh = isHome ? "H" : "V";
  const oppVh = isHome ? "V" : "H";

  // ---- player nodes -------------------------------------------------------
  const playerNodes: string[] = [];

  const totals = {
    g: 0,
    a: 0,
    sh: 0,
    pp: 0,
    freepos: 0,
    ejections: 0,
    misconducts: 0,
    brutalities: 0,
    steals: 0,
    turnovers: 0,
    ed: 0,
    blocks: 0,
    ga: 0,
    saves: 0,
  };

  rows.forEach((s) => {
    const g = goalsFor(s);
    const a = n(s.assists) || c(s.player_id, "assists");
    const sh = shotsFor(s);
    const steals = n(s.steals) + n(s.five_on_six_steals);
    const turnovers = n(s.turnovers) + n(s.off_turnover);
    const blocks = n(s.blocks) + n(s.five_on_six_blocks);
    const ed = c(s.player_id, "ed");
    const ejections = c(s.player_id, "ejections") || n(s.major_foul_against);
    const misconducts = c(s.player_id, "misconducts");
    const brutalities = c(s.player_id, "brutalities");
    const freepos = n(s.five_meter_taken_made) + n(s.five_meter_taken_miss);
    const ppGoals = n(s.ejection_shot_made);
    const ga =
      n(s.goals_against) + n(s.five_meter_goal_against) + n(s.five_on_six_goal_against);
    const saves = n(s.saves) + n(s.five_meter_save) + n(s.five_on_six_save);

    totals.g += g;
    totals.a += a;
    totals.sh += sh;
    totals.pp += ppGoals;
    totals.freepos += n(s.five_meter_taken_made);
    totals.ejections += ejections;
    totals.misconducts += misconducts;
    totals.brutalities += brutalities;
    totals.steals += steals;
    totals.turnovers += turnovers;
    totals.ed += ed;
    totals.blocks += blocks;
    totals.ga += ga;
    totals.saves += saves;

    const inner = [
      `<shots ${attrs({ g, a, sh })}/>`,
      `<goaltype ${attrs({
        gw: 0,
        pp: ppGoals,
        sh: 0,
        ua: 0,
        fg: 0,
        ot: 0,
        gt: 0,
        freepos: n(s.five_meter_taken_made),
      })}/>`,
      `<penalty ${attrs({
        count: ejections + misconducts + brutalities,
        ejections,
        penalties: n(s.five_meter_against),
        misconducts,
        brutalities,
      })}/>`,
      `<misc ${attrs({
        minutes: 0,
        seconds: 0,
        steals,
        turnovers,
        ejectionsDrawn: ed,
        blocks,
      })}/>`,
    ];

    if (playedGoalie(s)) {
      inner.push(
        `<goalie ${attrs({ ga, saves, minutes: 0, seconds: 0, wins: 0, losses: 0 })}/>`
      );
    }

    playerNodes.push(
      `      <player ${attrs({
        uni: s.jersey_number ?? "",
        name: fullName(s.first_name, s.last_name),
        checkname: checkName(s.first_name, s.last_name),
        gp: 1,
        code: s.is_goalie ? "G" : "",
        playerId: "",
      })}>\n` +
        inner.map((x) => `        ${x}`).join("\n") +
        `\n      </player>`
    );
  });

  const teamTotalsNode =
    `      <totals>\n` +
    `        <shots ${attrs({ g: totals.g, a: totals.a, sh: totals.sh })}/>\n` +
    `        <goaltype ${attrs({
      gw: 0,
      pp: totals.pp,
      sh: 0,
      ua: 0,
      fg: 0,
      ot: 0,
      gt: 0,
      freepos: totals.freepos,
    })}/>\n` +
    `        <penalty ${attrs({
      count: totals.ejections + totals.misconducts + totals.brutalities,
      ejections: totals.ejections,
      penalties: 0,
      misconducts: totals.misconducts,
      brutalities: totals.brutalities,
    })}/>\n` +
    `        <misc ${attrs({
      minutes: 0,
      seconds: 0,
      steals: totals.steals,
      turnovers: totals.turnovers,
      ejectionsDrawn: totals.ed,
      blocks: totals.blocks,
    })}/>\n` +
    `        <goalie ${attrs({ ga: totals.ga, saves: totals.saves, minutes: 0, seconds: 0 })}/>\n` +
    `      </totals>`;

  function lineScore(perPrd: number[], score: number): string {
    return (
      `      <linescore ${attrs({ prds: perPrd.length, score })}>\n` +
      perPrd
        .map((v, i) => `        <lineprd ${attrs({ prd: i + 1, score: v })}/>`)
        .join("\n") +
      `\n      </linescore>`
    );
  }

  const ourTeamNode =
    `    <team ${attrs({
      vh: ourVh,
      id: teamCode(teamName),
      name: teamName,
      code: teamCode(teamName),
    })}>\n` +
    lineScore(teamPrds, teamTotal) +
    `\n` +
    teamTotalsNode +
    `\n` +
    playerNodes.join("\n") +
    `\n    </team>`;

  const oppTeamNode =
    `    <team ${attrs({
      vh: oppVh,
      id: teamCode(opponent),
      name: opponent,
      code: teamCode(opponent),
    })}>\n` +
    lineScore(oppPrds, oppTotal) +
    `\n    </team>`;

  // ---- play-by-play -------------------------------------------------------
  const assistEvents = (events || []).filter((e: Any) => e.stat_type === "assist");
  const usedAssists = new Set<string>();
  function assistFor(goal: Any): string {
    const cands = assistEvents.filter(
      (a: Any) =>
        !usedAssists.has(a.id) &&
        a.period_id === goal.period_id &&
        a.value?.goal_player_id === goal.player_id
    );
    if (!cands.length) return "";
    cands.sort(
      (a: Any, b: Any) =>
        Math.abs(a.game_clock_seconds - goal.game_clock_seconds) -
        Math.abs(b.game_clock_seconds - goal.game_clock_seconds)
    );
    usedAssists.add(cands[0].id);
    return byPlayer.get(cands[0].player_id)?.jersey_number ?? "";
  }

  let runT = 0;
  let runO = 0;
  const scoreNodes = (events || [])
    .filter(
      (e: Any) =>
        GOAL_FOR_TYPES.includes(e.stat_type) || GOAL_AGAINST_TYPES.includes(e.stat_type)
    )
    .map((e: Any) => {
      const ours = GOAL_FOR_TYPES.includes(e.stat_type);
      if (ours) runT += 1;
      else runO += 1;
      const p = ours ? byPlayer.get(e.player_id) : undefined;
      const type =
        e.stat_type === "ejection_shot_made" || e.stat_type === "five_on_six_goal_against"
          ? "pp"
          : e.stat_type === "five_meter_taken_made" ||
              e.stat_type === "five_meter_goal_against"
            ? "freepos"
            : "";
      return `    <score ${attrs({
        vh: ours ? ourVh : oppVh,
        prd: periodNumber.get(e.period_id) ?? 0,
        time: formatClock(e.game_clock_seconds),
        uni: ours ? (p?.jersey_number ?? "") : (e.value?.opponent_cap_number ?? ""),
        name: ours ? fullName(p?.first_name, p?.last_name) : "",
        assist1: ours ? assistFor(e) : "",
        type,
        vscore: isHome ? runO : runT,
        hscore: isHome ? runT : runO,
      })}/>`;
    });

  const penaltyNodes = (events || [])
    .filter((e: Any) =>
      ["major_foul_against", "double_exclusion", "misconduct", "brutality"].includes(
        e.stat_type
      )
    )
    .map((e: Any) => {
      const p = byPlayer.get(e.player_id);
      const type =
        e.stat_type === "misconduct"
          ? "misconduct"
          : e.stat_type === "brutality"
            ? "brutality"
            : "ejection";
      return `    <penalty ${attrs({
        vh: ourVh,
        prd: periodNumber.get(e.period_id) ?? 0,
        time: formatClock(e.game_clock_seconds),
        uni: p?.jersey_number ?? "",
        name: fullName(p?.first_name, p?.last_name),
        type,
      })}/>`;
    });

  const generated = usDate(new Date().toISOString().slice(0, 10));
  const prds = Math.max(teamPrds.length, oppPrds.length, 4);
  const complete = (game?.status || "") === "completed" ? "final" : "inprogress";

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<wpgame ${attrs({ source: "FLUX Polo", version: "7.21.0", generated })}>\n` +
    `  <venue ${attrs({
      gameid: "",
      visid: teamCode(visName),
      visname: visName,
      homeid: teamCode(homeName),
      homename: homeName,
      date: usDate(game?.date),
      location: game?.location || "",
      stadium: "",
      start: "",
      end: "",
      duration: "",
      delay: "",
      attend: 0,
      schednote: "",
      leaguegame: "N",
      neutralgame: "N",
    })}>\n` +
    `    <officials/>\n` +
    `  </venue>\n` +
    `  <status ${attrs({ complete: complete === "final" ? "Y" : "N", prds })}/>\n` +
    (isHome ? `${oppTeamNode}\n${ourTeamNode}` : `${ourTeamNode}\n${oppTeamNode}`) +
    `\n  <scores>\n${scoreNodes.join("\n")}\n  </scores>\n` +
    `  <penalties>\n${penaltyNodes.join("\n")}\n  </penalties>\n` +
    `  <goaliechanges/>\n` +
    `</wpgame>\n`
  );
}

export function downloadXml(xml: string, filename: string) {
  const blob = new Blob([xml], { type: "application/xml;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export { safeFilename };
