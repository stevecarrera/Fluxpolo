import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Clock } from "lucide-react";
import { useState, useRef } from "react";

interface TimeEntryDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (timeInSeconds: number, opponentCapNumber?: number | null) => void;
  playerNumber: string;
  playerName: string;
  periodLabel?: string;
  statType: string;
  /** Skip the opponent cap field when it was already collected earlier in the flow */
  hideOpponentCap?: boolean;
}

// Smart time parsing: "5" → 0:05, "45" → 0:45, "530" → 5:30, "0530" → 5:30
const parseTimeInput = (input: string): { minutes: number; seconds: number } | null => {
  const digits = input.replace(/\D/g, '');
  
  if (digits.length === 0) return null;
  
  let mins = 0;
  let secs = 0;
  
  if (digits.length === 1) {
    // "5" → 0:05
    secs = parseInt(digits);
  } else if (digits.length === 2) {
    // "45" → 0:45
    secs = parseInt(digits);
  } else if (digits.length === 3) {
    // "530" → 5:30
    mins = parseInt(digits[0]);
    secs = parseInt(digits.slice(1));
  } else if (digits.length >= 4) {
    // "0530" → 5:30
    mins = parseInt(digits.slice(0, digits.length - 2));
    secs = parseInt(digits.slice(-2));
  }
  
  // Validate ranges (0-8 min, 0-59 sec)
  if (mins > 8 || mins < 0 || secs > 59 || secs < 0) return null;
  
  return { minutes: mins, seconds: secs };
};

export function TimeEntryDialog({
  open,
  onClose,
  onSubmit,
  playerNumber,
  playerName,
  periodLabel,
  statType,
  hideOpponentCap = false,
}: TimeEntryDialogProps) {
  const [timeInput, setTimeInput] = useState<string>("");
  const [parsedTime, setParsedTime] = useState<{ minutes: number; seconds: number } | null>(null);
  const [opponentCapNumber, setOpponentCapNumber] = useState<string>("");
  const [showCapError, setShowCapError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const requiresOpponentCap = !hideOpponentCap && [
    "earned_exclusion",
    "earned_five_meter", 
    "goal_against",
    "five_meter_goal_against",
    "five_on_six_goal_against",
    "double_exclusion"
  ].includes(statType);

  const handleTimeInputChange = (value: string) => {
    // Only allow digits, max 4 chars
    const sanitized = value.replace(/\D/g, '').slice(0, 4);
    setTimeInput(sanitized);
    setParsedTime(parseTimeInput(sanitized));
  };

  const handleSubmit = () => {
    // Check if opponent cap number is required but missing
    if (requiresOpponentCap && !opponentCapNumber.trim()) {
      setShowCapError(true);
      return;
    }

    if (!parsedTime) return;
    
    const opponentCap = opponentCapNumber ? parseInt(opponentCapNumber) : null;
    const totalSeconds = parsedTime.minutes * 60 + parsedTime.seconds;
    
    // Require at least 1 second to ensure event appears in game log
    if (totalSeconds < 1) return;
    
    onSubmit(totalSeconds, opponentCap);
    handleClose();
  };

  const handleClose = () => {
    setTimeInput("");
    setParsedTime(null);
    setOpponentCapNumber("");
    setShowCapError(false);
    onClose();
  };

  const getStatLabel = (type: string) => {
    const labels: Record<string, string> = {
      goal: "Goal",
      earned_exclusion: "Exclusion",
      earned_five_meter: "Earned 5M",
      five_meter_against: "5M Against",
      major_foul_against: "Exclusion",
      double_exclusion: "Double Exclusion",
      goalie_ex_five_meter: "Ex/5M",
      goal_against: "Goal Against",
      five_meter_goal_against: "5M Goal Against",
      five_on_six_goal_against: "5v6 Goal Against",
      ejection_shot_made: "Ejection Shot",
      five_meter_taken_made: "5M Penalty Shot",
      direct_shot_made: "Direct Shot",
    };
    return labels[type] || type;
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent 
        className="sm:max-w-md"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <div className="space-y-4">
          <div className="text-center">
            <div className="text-3xl font-bold text-primary mb-1">#{playerNumber}</div>
            <div className="text-lg font-semibold">{playerName}</div>
            <div className="text-sm text-muted-foreground mt-2">
              {getStatLabel(statType)} - {periodLabel}
            </div>
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground mt-1">
              <Clock className="h-4 w-4" />
              <span>Enter game time (required, min 0:01)</span>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="time">Game Time</Label>
            <Input
              ref={inputRef}
              id="time"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={timeInput}
              onChange={(e) => handleTimeInputChange(e.target.value)}
              placeholder="e.g. 530 = 5:30"
              className="text-center text-2xl font-mono tracking-wider"
            />
            {/* Live preview */}
            <div className="text-center text-xl font-semibold text-primary">
              {parsedTime ? `${parsedTime.minutes}:${String(parsedTime.seconds).padStart(2, '0')}` : '--:--'}
            </div>
            <p className="text-xs text-muted-foreground text-center">
              1-2 digits = seconds • 3-4 digits = min + sec
            </p>
          </div>

        {/* Opponent Cap Number Input - for exclusions, 5M, and goals against */}
        {requiresOpponentCap && (
          <div className="space-y-2">
            <Label htmlFor="opponent_cap" className={showCapError ? "text-destructive" : ""}>
              Opponent Cap # (required)
            </Label>
            <Input
              id="opponent_cap"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              min="1"
              max="99"
              value={opponentCapNumber}
              onChange={(e) => {
                setOpponentCapNumber(e.target.value);
                setShowCapError(false);
              }}
              placeholder="Cap #"
              className={`text-center text-lg ${showCapError ? "border-destructive" : ""}`}
            />
            {showCapError && (
              <p className="text-sm text-destructive">Opponent cap number is required</p>
            )}
          </div>
        )}

        <Button
          onClick={handleSubmit}
          size="lg"
          className="h-11 w-full"
          variant="default"
          disabled={
            (requiresOpponentCap && !opponentCapNumber.trim()) ||
            !parsedTime ||
            (parsedTime.minutes === 0 && parsedTime.seconds === 0)
          }
        >
          Submit
        </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
