import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatButton } from "./StatButton";
import { ShotDetailDialog } from "./ShotDetailDialog";
import { GoalAgainstDetailDialog } from "./GoalAgainstDetailDialog";
import { TimeEntryDialog } from "./TimeEntryDialog";
import { AssistSelectionDialog } from "./AssistSelectionDialog";
import { GoalTypeDialog } from "./GoalTypeDialog";
import { ShotMissTypeDialog } from "./ShotMissTypeDialog";
import { OpponentCapDialog } from "./OpponentCapDialog";
import { GoalPhaseDialog, type GoalPhase } from "./GoalPhaseDialog";
import { useAuth } from "@/hooks/useAuth";
import { getShowGoalsByPhase } from "@/hooks/useShowGoalsByPhase";
import { useQuickMode } from "@/hooks/useQuickMode";
import { routeStatTap } from "@/lib/quickModeRouting";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { toast } from "sonner";

interface Player {
  id: string;
  jersey_number: string;
  first_name: string | null;
  last_name: string | null;
  is_goalie: boolean;
}

interface PlayerStatPadProps {
  player: Player;
  allPlayers: Player[];
  onSubmit: (statType: string, timeInSeconds?: number | null, opponentCapNumber?: number | null, additionalValue?: any) => void;
  onCancel: () => void;
  periodLabel?: string;
}

// Organized by category with headers
const FIELD_STATS = [
  { type: "header", label: "OFFENSE", category: true },
  { type: "goal", label: "Goals" },
  { type: "assist", label: "Assists" },
  { type: "shot_miss", label: "Missed Shot" },
  { type: "earned_exclusion", label: "Earned Exclusion" },
  { type: "earned_five_meter", label: "Earned 5M" },

  { type: "header", label: "DEFENSE", category: true },
  { type: "steal", label: "Steals" },
  { type: "field_block", label: "Blocks" },
  { type: "major_foul_against", label: "Exclusion" },
  { type: "double_exclusion", label: "Double Exclusion" },
  { type: "five_meter_against", label: "5M Against" },
  { type: "misconduct", label: "Misconduct" },
  { type: "brutality", label: "Brutality" },

  { type: "header", label: "5 ON 6 DEFENSE", category: true },
  { type: "five_on_six_steal", label: "5v6 Steal" },
  { type: "five_on_six_field_block", label: "5v6 Block" },

  { type: "header", label: "OTHER", category: true },
  { type: "off_turnover", label: "Offensive TO" },
  { type: "turnover", label: "Other TOs" },
  { type: "sprint_won", label: "Sprint Won" },
  { type: "sprint_lost", label: "Sprint Lost" },
];

// Organized by category with headers for goalies - Defense first (most common)
const GOALIE_STATS = [
  { type: "header", label: "DEFENSE", category: true },
  { type: "save", label: "Saves" },
  { type: "steal", label: "Steals" },
  { type: "shot_miss", label: "Missed Shot" },
  { type: "goal_against", label: "GA" },
  { type: "goalie_ex_five_meter", label: "Ex/5M" },
  { type: "five_meter_save", label: "5M Shot Save" },
  { type: "five_meter_miss", label: "5M Miss" },
  { type: "misconduct", label: "Misconduct" },
  { type: "brutality", label: "Brutality" },

  { type: "header", label: "5 ON 6 DEFENSE", category: true },
  { type: "five_on_six_steal", label: "5v6 Steal" },
  { type: "five_on_six_save", label: "5v6 Save" },
  { type: "five_on_six_shot_miss", label: "5v6 Miss" },

  { type: "header", label: "OFFENSE", category: true },
  { type: "goal", label: "Goals" },
  { type: "assist", label: "Assists" },
  { type: "off_shot_miss", label: "Missed Shot" },

  { type: "header", label: "OTHER", category: true },
  { type: "turnover", label: "TOs" },
];

// Simple stats that submit instantly (no dialog needed)
const SIMPLE_STATS = [
  "steal", "turnover", "off_turnover", "sprint_won", "sprint_lost",
  "five_on_six_steal", "assist",
];

// Stats that need time entry dialog directly on tap
const TIME_TRACKED_STATS = [
  "goal",
  "ejection_shot_made",
  "five_meter_taken_made",
  "direct_shot_made",
  "earned_exclusion",
  "earned_five_meter",
  "five_meter_against",
  "major_foul_against",
  "double_exclusion",
  "goalie_ex_five_meter",
  "goal_against",
  "five_meter_goal_against",
  "five_on_six_goal_against",
  "misconduct",
  "brutality",
];

// Stats that open time entry directly on tap (no select-then-submit)
const DIRECT_TIME_STATS = [
  "earned_exclusion", "earned_five_meter", "five_meter_against",
  "major_foul_against", "double_exclusion", "goalie_ex_five_meter",
  "misconduct", "brutality",
];

const STAT_LABELS: Record<string, string> = {
  steal: "Steal",
  turnover: "TO",
  off_turnover: "Offensive TO",
  sprint_won: "Sprint Won",
  sprint_lost: "Sprint Lost",
  five_on_six_steal: "5v6 Steal",
  assist: "Assist",
  earned_exclusion: "Earned Exclusion",
  earned_five_meter: "Earned 5M",
  five_meter_against: "5M Against",
  major_foul_against: "Exclusion",
  double_exclusion: "Double Exclusion",
  goalie_ex_five_meter: "Ex/5M",
  misconduct: "Misconduct",
  brutality: "Brutality",
  save: "Save",
  five_meter_save: "5M Shot Save",
  five_on_six_save: "5v6 Save",
  shot_miss: "Missed Shot",
  five_meter_miss: "5M Miss",
  five_on_six_shot_miss: "5v6 Miss",
  field_block: "Block",
  five_on_six_field_block: "5v6 Block",
  goal: "Goal",
  ejection_shot_made: "Ejection Goal",
  five_meter_taken_made: "5M Goal",
  direct_shot_made: "Direct Goal",
  goal_against: "GA",
  five_meter_goal_against: "5M GA",
  five_on_six_goal_against: "5v6 GA",
};

export function PlayerStatPad({ player, allPlayers, onSubmit, onCancel, periodLabel }: PlayerStatPadProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [shotDetailOpen, setShotDetailOpen] = useState(false);
  const [gaDetailOpen, setGaDetailOpen] = useState(false);
  const [timeEntryOpen, setTimeEntryOpen] = useState(false);
  const [assistDialogOpen, setAssistDialogOpen] = useState(false);
  const [goalTypeOpen, setGoalTypeOpen] = useState(false);
  const [shotMissTypeOpen, setShotMissTypeOpen] = useState(false);
  const [opponentCapOpen, setOpponentCapOpen] = useState(false);
  const [pendingStatType, setPendingStatType] = useState<string | null>(null);
  const [pendingGAType, setPendingGAType] = useState<string | null>(null);
  const [pendingShotType, setPendingShotType] = useState<'shot_miss' | 'ejection_shot_miss' | 'five_meter_taken_miss' | 'direct_shot_miss' | null>(null);
  const [pendingGoalData, setPendingGoalData] = useState<{ timeInSeconds: number; opponentCapNumber?: number | null; goalType: string } | null>(null);
  const [pendingGoalieStatType, setPendingGoalieStatType] = useState<string | null>(null);
  const [phaseDialogOpen, setPhaseDialogOpen] = useState(false);
  const [pendingPhaseFor, setPendingPhaseFor] = useState<"goal" | "ga" | null>(null);
  const [pendingGAData, setPendingGAData] = useState<{ statType: string; timeInSeconds: number } | null>(null);
  const [gaOpponentCapOpen, setGaOpponentCapOpen] = useState(false);
  const [pendingGAOpponentCap, setPendingGAOpponentCap] = useState<number | null>(null);

  // Whether the "Goals by Phase" detail (Attack / Center / Counter) is enabled.
  // Read fresh from storage at decision time so a Settings change applies
  // without remounting the pad.
  const { user } = useAuth();
  const phaseDetailEnabled = () => getShowGoalsByPhase(user?.id);

  // Quick Mode: goals, exclusions and penalties ask only for the game clock;
  // every other stat logs in one tap. Detailed Mode leaves every flow as-is.
  const { quickMode } = useQuickMode();
  // True while the open time dialog belongs to a Quick Mode "clock only" stat.
  const [quickTimeOnly, setQuickTimeOnly] = useState(false);

  const stats = player.is_goalie ? GOALIE_STATS : FIELD_STATS;
  
  // Field player stats that need opponent cap tracking
  const FIELD_OPPONENT_CAP_STATS = ["field_block", "five_on_six_field_block"];
  
  // Goalie stats that need opponent cap tracking
  const GOALIE_OPPONENT_CAP_STATS = [
    "save",
    "five_meter_save",
    "five_on_six_save",
    "shot_miss",
    "five_meter_miss",
    "five_on_six_shot_miss",
  ];

  const showToast = (statType: string, opponentCap?: number | null) => {
    const label = STAT_LABELS[statType] || statType;
    if (opponentCap) {
      toast.success(`${label} for #${player.jersey_number} (opponent #${opponentCap})`);
    } else {
      toast.success(`${label} recorded for #${player.jersey_number}`);
    }
  };

  const handleStatClick = (statType: string) => {
    const route = routeStatTap(statType, player.is_goalie ? "goalie" : "field", quickMode);
    if (route.step === "immediate") {
      onSubmit(route.statType, undefined, undefined, route.value);
      showToast(route.statType);
      onCancel();
      return;
    }
    if (route.step === "time_only") {
      setQuickTimeOnly(true);
      setPendingStatType(route.statType);
      setTimeEntryOpen(true);
      return;
    }
    setQuickTimeOnly(false);

    // Goals: show goal type selection
    if (statType === "goal") {
      setGoalTypeOpen(true);
    } 
    // Field player blocks: opponent cap dialog
    else if (!player.is_goalie && FIELD_OPPONENT_CAP_STATS.includes(statType)) {
      setPendingGoalieStatType(statType);
      setOpponentCapOpen(true);
    }
    // Goalie-specific stats: opponent cap dialog
    else if (player.is_goalie && GOALIE_OPPONENT_CAP_STATS.includes(statType)) {
      setPendingGoalieStatType(statType);
      setOpponentCapOpen(true);
    }
    // Shot miss type selection
    else if (statType === "shot_miss" || statType === "off_shot_miss") {
      setShotMissTypeOpen(true);
    }
    // Goal Against: GA detail dialog
    else if (statType === "goal_against") {
      setGaDetailOpen(true);
    }
    // Time-tracked stats: open time entry directly
    else if (DIRECT_TIME_STATS.includes(statType)) {
      setPendingStatType(statType);
      setTimeEntryOpen(true);
    }
    // Simple stats: submit immediately and close
    else if (SIMPLE_STATS.includes(statType)) {
      onSubmit(statType);
      showToast(statType);
      onCancel();
    }
  };
  
  const handleOpponentCapSubmit = (opponentCapNumber: number | null) => {
    if (pendingGoalieStatType) {
      const value: any = {};
      if (opponentCapNumber) {
        value.opponent_cap_number = opponentCapNumber;
      }
      // Add miss_type for missed shot stats
      if (pendingGoalieStatType === "shot_miss") {
        value.miss_type = "regular";
      }
      
      onSubmit(pendingGoalieStatType, null, null, Object.keys(value).length > 0 ? value : undefined);
      showToast(pendingGoalieStatType, opponentCapNumber);
    }
    setOpponentCapOpen(false);
    setPendingGoalieStatType(null);
    onCancel();
  };

  const handleGoalTypeSelect = (type: "goal" | "ejection_shot_made" | "five_meter_taken_made" | "direct_shot_made") => {
    setPendingStatType(type);
    setGoalTypeOpen(false);
    setTimeEntryOpen(true);
  };

  const handleShotMissTypeSelect = (type: "shot_miss" | "ejection_shot_miss" | "five_meter_taken_miss" | "direct_shot_miss") => {
    setPendingShotType(type);
    setShotDetailOpen(true);
  };

  const handleShotDetail = (detail: "post_bar" | "wide" | "field_block" | "goalie_block" | "skip") => {
    setIsSubmitting(true);
    const statType = pendingShotType || "shot_miss";
    
    if (detail === "skip") {
      onSubmit(statType);
    } else {
      onSubmit(statType, null, null, { shot_detail: detail });
    }
    
    showToast(statType);
    setPendingShotType(null);
    setIsSubmitting(false);
    onCancel();
  };

  const handleGADetail = (detail: "regular" | "five_meter" | "five_on_six" | "skip") => {
    let statType = "goal_against";
    if (detail === "five_meter") {
      statType = "five_meter_goal_against";
    } else if (detail === "five_on_six") {
      statType = "five_on_six_goal_against";
    }
    
    setPendingStatType(statType);
    setPendingGAType(detail === "skip" ? null : detail);
    setPendingGAOpponentCap(null);
    setGaOpponentCapOpen(true);
  };

  const handleGAOpponentCapSubmit = (opponentCapNumber: number | null) => {
    setPendingGAOpponentCap(opponentCapNumber);
    setGaOpponentCapOpen(false);
    setTimeEntryOpen(true);
  };

  const handleTimeEntry = (timeInSeconds: number, opponentCapNumber?: number | null) => {
    if (pendingStatType && quickTimeOnly) {
      // Quick Mode: the clock was the only prompt — log now, no further dialogs.
      setIsSubmitting(true);
      onSubmit(pendingStatType, timeInSeconds);
      showToast(pendingStatType);
      setPendingStatType(null);
      setQuickTimeOnly(false);
      setIsSubmitting(false);
      onCancel();
      return;
    }
    if (pendingStatType) {
      const GOAL_TYPES = ["goal", "ejection_shot_made", "five_meter_taken_made", "direct_shot_made"];
      const GA_TYPES = ["goal_against", "five_meter_goal_against", "five_on_six_goal_against"];
      if (GOAL_TYPES.includes(pendingStatType)) {
        setPendingGoalData({ timeInSeconds, opponentCapNumber, goalType: pendingStatType });
        setTimeEntryOpen(false);
        // Auto-map / skip phase for known goal types
        if (pendingStatType === "ejection_shot_made") {
          // xtra_man auto; go straight to assist, phase applied on submit
          setAssistDialogOpen(true);
        } else if (pendingStatType === "five_meter_taken_made") {
          setAssistDialogOpen(true);
        } else {
          // regular goal or direct shot -> ask phase first (unless disabled)
          if (phaseDetailEnabled()) {
            setPendingPhaseFor("goal");
            setPhaseDialogOpen(true);
          } else {
            // skip the phase detail; go straight to assist
            setAssistDialogOpen(true);
          }
        }
      } else if (GA_TYPES.includes(pendingStatType)) {
        setTimeEntryOpen(false);
        if (pendingStatType === "five_on_six_goal_against" || pendingStatType === "five_meter_goal_against") {
          // 5v6 GA auto-tags as xtra_man, 5M GA auto-tags as five_meter — no prompt
          setIsSubmitting(true);
          const value: any = {
            phase: pendingStatType === "five_on_six_goal_against" ? "xtra_man" : "five_meter",
          };
          if (pendingGAOpponentCap) value.opponent_cap_number = pendingGAOpponentCap;
          onSubmit(pendingStatType, timeInSeconds, null, value);
          showToast(pendingStatType);
          setPendingStatType(null);
          setPendingGAType(null);
          setPendingGAOpponentCap(null);
          setIsSubmitting(false);
          onCancel();
        } else if (phaseDetailEnabled()) {
          // regular GA and 5M GA -> ask phase
          setPendingGAData({ statType: pendingStatType, timeInSeconds });
          setPendingPhaseFor("ga");
          setPhaseDialogOpen(true);
        } else {
          // phase detail disabled -> save immediately, no phase prompt
          setIsSubmitting(true);
          const value: any = {};
          if (pendingGAOpponentCap) value.opponent_cap_number = pendingGAOpponentCap;
          onSubmit(pendingStatType, timeInSeconds, null, Object.keys(value).length ? value : undefined);
          showToast(pendingStatType);
          setPendingStatType(null);
          setPendingGAType(null);
          setPendingGAOpponentCap(null);
          setIsSubmitting(false);
          onCancel();
        }
      } else {
        setIsSubmitting(true);
        onSubmit(pendingStatType, timeInSeconds, opponentCapNumber);
        showToast(pendingStatType);
        
        setPendingStatType(null);
        setPendingGAType(null);
        setIsSubmitting(false);
        onCancel();
      }
    }
  };

  const handlePhaseSelect = (phase: GoalPhase | null) => {
    setPhaseDialogOpen(false);
    if (pendingPhaseFor === "goal" && pendingGoalData) {
      // stash phase on the goal payload and continue to assist
      const nextGoalData: any = { ...pendingGoalData };
      if (phase) nextGoalData.phase = phase;
      setPendingGoalData(nextGoalData);
      setPendingPhaseFor(null);
      setAssistDialogOpen(true);
    } else if (pendingPhaseFor === "ga" && pendingGAData) {
      setIsSubmitting(true);
      const value: any = {};
      if (phase) value.phase = phase;
      if (pendingGAOpponentCap) value.opponent_cap_number = pendingGAOpponentCap;
      onSubmit(pendingGAData.statType, pendingGAData.timeInSeconds, null, Object.keys(value).length ? value : undefined);
      showToast(pendingGAData.statType);
      setPendingGAData(null);
      setPendingPhaseFor(null);
      setPendingStatType(null);
      setPendingGAType(null);
      setPendingGAOpponentCap(null);
      setIsSubmitting(false);
      onCancel();
    }
  };

  const handleAssistSelection = (assistPlayerId: string) => {
    setIsSubmitting(true);
    if (pendingGoalData) {
      const extra: any = { assist_player_id: assistPlayerId };
      // Apply auto phase for ejection goal
      if (pendingGoalData.goalType === "ejection_shot_made") extra.phase = "xtra_man";
      if (pendingGoalData.goalType === "five_meter_taken_made") extra.phase = "five_meter";
      const explicitPhase = (pendingGoalData as any).phase;
      if (explicitPhase) extra.phase = explicitPhase;
      onSubmit(
        pendingGoalData.goalType, 
        pendingGoalData.timeInSeconds, 
        pendingGoalData.opponentCapNumber,
        extra
      );
      showToast(pendingGoalData.goalType);
    }
    
    setPendingGoalData(null);
    setPendingStatType(null);
    setAssistDialogOpen(false);
    setIsSubmitting(false);
    onCancel();
  };

  const handleAssistSkip = () => {
    setIsSubmitting(true);
    if (pendingGoalData) {
      const extra: any = {};
      if (pendingGoalData.goalType === "ejection_shot_made") extra.phase = "xtra_man";
      if (pendingGoalData.goalType === "five_meter_taken_made") extra.phase = "five_meter";
      const explicitPhase = (pendingGoalData as any).phase;
      if (explicitPhase) extra.phase = explicitPhase;
      onSubmit(
        pendingGoalData.goalType,
        pendingGoalData.timeInSeconds,
        pendingGoalData.opponentCapNumber,
        Object.keys(extra).length ? extra : undefined
      );
      showToast(pendingGoalData.goalType);
    }
    
    setPendingGoalData(null);
    setPendingStatType(null);
    setAssistDialogOpen(false);
    setIsSubmitting(false);
    onCancel();
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <motion.div 
      className="fixed inset-0 bg-white z-50 flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      {/* Header */}
      <div className="bg-gradient-to-b from-[#007AFF]/90 to-[#0066DD]/90 backdrop-blur-xl text-white p-4 flex items-center justify-center relative border-b border-white/10">
        <div className="flex flex-col items-center gap-1.5">
          <div className="text-3xl font-bold">#{player.jersey_number}</div>
          <div className="text-lg font-semibold">
            {player.first_name && player.last_name 
              ? `${player.first_name} ${player.last_name}` 
              : `Player #${player.jersey_number}`}
          </div>
          {player.is_goalie && (
            <div className="text-xs opacity-80 font-medium">Goalkeeper</div>
          )}
          {quickMode && (
            <div className="text-[11px] font-semibold uppercase tracking-wide bg-white/20 rounded-full px-2.5 py-0.5">
              Quick Mode
            </div>
          )}
          {periodLabel && (
            <div className="text-xs font-medium text-white/70 mt-0.5">
              Recording for {periodLabel}
            </div>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onCancel}
          className="absolute top-3 right-3 text-white hover:bg-white/20 rounded-full h-8 w-8"
        >
          <X className="h-5 w-5" strokeWidth={2.5} />
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="flex-1 overflow-y-auto p-6 pb-28">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 max-w-4xl mx-auto">
          {stats.map((stat, index) => {
            if (stat.category) {
              return (
                <div
                  key={`${stat.type}-${index}`}
                  className="col-span-2 md:col-span-3 lg:col-span-4 mt-4 first:mt-0"
                >
                  <div className="bg-gray-100 text-[#007AFF] font-semibold text-xs uppercase tracking-wider px-4 py-2.5 rounded-xl text-center">
                    {stat.label}
                  </div>
                </div>
              );
            }

            return (
              <Button
                key={stat.type}
                onClick={() => handleStatClick(stat.type)}
                disabled={isSubmitting}
                className={cn(
                  "h-16 text-lg font-semibold rounded-3xl border-2 w-full",
                  "transition-all duration-200 ease-out haptic-button",
                  "flex items-center justify-center",
                  "bg-white text-gray-900 border-gray-300 hover:border-gray-400 shadow-sm hover:shadow-md",
                  isSubmitting && "opacity-50 cursor-not-allowed"
                )}
              >
                {stat.label}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Footer - Cancel only */}
      <div className="fixed bottom-0 left-0 right-0 backdrop-blur-md bg-white/95 ios-blur rounded-t-3xl shadow-2xl p-4 border-t border-gray-200">
        <Button
          onClick={onCancel}
          className="w-full h-10 text-sm font-medium rounded-3xl bg-gray-100 text-gray-900 hover:bg-gray-200 haptic-button"
        >
          Cancel
        </Button>
      </div>

      {/* Shot Detail Dialog */}
      <ShotDetailDialog
        open={shotDetailOpen}
        onClose={() => {
          setShotDetailOpen(false);
          setPendingShotType(null);
        }}
        onSelect={handleShotDetail}
        playerNumber={player.jersey_number}
        playerName={player.first_name && player.last_name ? `${player.first_name} ${player.last_name}` : `Player #${player.jersey_number}`}
      />

      {/* Goal Against Detail Dialog */}
      <GoalAgainstDetailDialog
        open={gaDetailOpen}
        onClose={() => {
          setGaDetailOpen(false);
        }}
        onSelect={handleGADetail}
        playerNumber={player.jersey_number}
        playerName={player.first_name && player.last_name ? `${player.first_name} ${player.last_name}` : `Player #${player.jersey_number}`}
      />

      {/* Time Entry Dialog */}
      <TimeEntryDialog
        open={timeEntryOpen}
        onClose={() => {
          setTimeEntryOpen(false);
          setPendingStatType(null);
          setQuickTimeOnly(false);
        }}
        onSubmit={handleTimeEntry}
        playerNumber={player.jersey_number}
        playerName={player.first_name && player.last_name ? `${player.first_name} ${player.last_name}` : `Player #${player.jersey_number}`}
        periodLabel={periodLabel}
        statType={pendingStatType || ""}
        hideOpponentCap={
          quickTimeOnly ||
          !!pendingStatType &&
          ["goal_against", "five_meter_goal_against", "five_on_six_goal_against"].includes(pendingStatType)
        }
      />

      {/* Assist Selection Dialog */}
      <AssistSelectionDialog
        open={assistDialogOpen}
        onClose={handleAssistSkip}
        onSelectAssist={handleAssistSelection}
        players={allPlayers}
        scorerId={player.id}
      />

      {/* Goal Type Selection Dialog */}
      <GoalTypeDialog
        open={goalTypeOpen}
        onClose={() => setGoalTypeOpen(false)}
        onSelect={handleGoalTypeSelect}
        playerNumber={player.jersey_number}
        playerName={player.first_name && player.last_name ? `${player.first_name} ${player.last_name}` : `Player #${player.jersey_number}`}
      />

      {/* Shot Miss Type Selection Dialog */}
      <ShotMissTypeDialog
        open={shotMissTypeOpen}
        onClose={() => setShotMissTypeOpen(false)}
        onSelect={handleShotMissTypeSelect}
        playerNumber={player.jersey_number}
        playerName={player.first_name && player.last_name ? `${player.first_name} ${player.last_name}` : `Player #${player.jersey_number}`}
      />

      {/* Opponent Cap Dialog for Goalie Saves/Misses */}
      <OpponentCapDialog
        open={opponentCapOpen}
        onClose={() => {
          setOpponentCapOpen(false);
          setPendingGoalieStatType(null);
        }}
        onSubmit={handleOpponentCapSubmit}
        statLabel={pendingGoalieStatType ? (STAT_LABELS[pendingGoalieStatType] || pendingGoalieStatType) : ""}
      />

      {/* Opponent Cap Dialog for Goals Against */}
      <OpponentCapDialog
        open={gaOpponentCapOpen}
        onClose={() => {
          setGaOpponentCapOpen(false);
          setPendingStatType(null);
          setPendingGAType(null);
          setPendingGAOpponentCap(null);
        }}
        onSubmit={handleGAOpponentCapSubmit}
        statLabel={pendingStatType ? (STAT_LABELS[pendingStatType] || "Goal Against") : "Goal Against"}
        required
      />

      {/* Goal Phase Dialog */}
      <GoalPhaseDialog
        open={phaseDialogOpen}
        onClose={() => setPhaseDialogOpen(false)}
        onSelect={handlePhaseSelect}
        title={pendingPhaseFor === "ga" ? "Goal Against Phase" : "Phase of Play"}
        subtitle={pendingPhaseFor === "ga" ? "Which phase were they scoring in?" : "Where did this goal come from?"}
      />
    </motion.div>
  );
}