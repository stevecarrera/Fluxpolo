import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SkipDetailsBar } from "@/components/SkipDetailsBar";
import { Button } from "@/components/ui/button";

export type GoalPhase = "attack" | "counter_attack" | "xtra_man" | "center" | "five_meter";

interface GoalPhaseDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (phase: GoalPhase | null) => void;
  title?: string;
  subtitle?: string;
}

const OPTIONS: { value: GoalPhase; label: string }[] = [
  { value: "attack", label: "Attack" },
  { value: "counter_attack", label: "Counter" },
  { value: "center", label: "Center" },
];

export function GoalPhaseDialog({
  open,
  onClose,
  onSelect,
  title = "Phase of Play",
  subtitle = "Where did this goal come from?",
}: GoalPhaseDialogProps) {
  const handleSelect = (phase: GoalPhase) => {
    onSelect(phase);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
        <div className="bg-gradient-to-b from-[#007AFF]/90 to-[#0066DD]/90 backdrop-blur-xl text-white p-6 text-center">
          <div className="text-lg font-semibold mb-1">{title}</div>
          <div className="text-sm opacity-90">{subtitle}</div>
        </div>

        <div className="p-6 space-y-3">
          <SkipDetailsBar
            onClick={() => {
              onSelect(null);
              onClose();
            }}
          />
          {OPTIONS.map((opt) => (
            <Button
              key={opt.value}
              onClick={() => handleSelect(opt.value)}
              className="w-full h-16 text-lg font-semibold rounded-3xl bg-white text-gray-900 border-2 border-gray-300 hover:border-[#007AFF] hover:bg-gray-50"
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export const PHASE_LABELS: Record<GoalPhase, string> = {
  attack: "Attack",
  counter_attack: "Counter Attack",
  xtra_man: "6v5 Goal",
  center: "Center",
  five_meter: "5-Meter",
};