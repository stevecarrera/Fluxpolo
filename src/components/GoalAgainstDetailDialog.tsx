import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SkipDetailsBar } from "@/components/SkipDetailsBar";
import { Button } from "@/components/ui/button";
import { Users, Target, ShieldAlert } from "lucide-react";

interface GoalAgainstDetailDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (detail: "regular" | "five_meter" | "five_on_six" | "skip") => void;
  playerNumber: string;
  playerName: string;
}

export function GoalAgainstDetailDialog({
  open,
  onClose,
  onSelect,
  playerNumber,
  playerName,
}: GoalAgainstDetailDialogProps) {
  const handleSelect = (detail: "regular" | "five_meter" | "five_on_six" | "skip") => {
    onSelect(detail);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <div className="space-y-4">
          <div className="text-center">
            <div className="text-3xl font-bold text-primary mb-1">#{playerNumber}</div>
            <div className="text-lg font-semibold">{playerName}</div>
            <div className="text-sm text-muted-foreground mt-2">What type of goal was it?</div>
          </div>

          <SkipDetailsBar onClick={() => handleSelect("skip")} />

          <div className="grid grid-cols-2 gap-3">
            <Button
              onClick={() => handleSelect("regular")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Target className="h-6 w-6" />
              <span>Regular GA</span>
            </Button>

            <Button
              onClick={() => handleSelect("five_meter")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <ShieldAlert className="h-6 w-6" />
              <span>5M Goal</span>
            </Button>

            <Button
              onClick={() => handleSelect("five_on_six")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Users className="h-6 w-6" />
              <span>5 on 6 Goal</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
