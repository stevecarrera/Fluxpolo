import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface GoalTypeDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (type: "goal" | "ejection_shot_made" | "five_meter_taken_made" | "direct_shot_made") => void;
  playerNumber: string;
  playerName: string;
}

export function GoalTypeDialog({
  open,
  onClose,
  onSelect,
  playerNumber,
  playerName,
}: GoalTypeDialogProps) {
  const handleSelect = (type: "goal" | "ejection_shot_made" | "five_meter_taken_made" | "direct_shot_made") => {
    onSelect(type);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md rounded-3xl p-0 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-b from-[#007AFF]/90 to-[#0066DD]/90 backdrop-blur-xl text-white p-6 text-center">
          <div className="text-2xl font-bold mb-1">#{playerNumber}</div>
          <div className="text-lg font-semibold mb-2">{playerName}</div>
          <div className="text-sm opacity-90">Select Goal Type</div>
        </div>

        {/* Options */}
        <div className="p-6 space-y-3">
          <Button
            onClick={() => handleSelect("goal")}
            className="w-full h-16 text-lg font-semibold rounded-3xl bg-white text-gray-900 border-2 border-gray-300 hover:border-[#007AFF] hover:bg-gray-50"
          >
            Regular Goal
          </Button>
          
          <Button
            onClick={() => handleSelect("ejection_shot_made")}
            className="w-full h-16 text-lg font-semibold rounded-3xl bg-white text-gray-900 border-2 border-gray-300 hover:border-[#007AFF] hover:bg-gray-50"
          >
            Ejection Shot Goal (6v5)
          </Button>

          <Button
            onClick={() => handleSelect("five_meter_taken_made")}
            className="w-full h-16 text-lg font-semibold rounded-3xl bg-white text-gray-900 border-2 border-gray-300 hover:border-[#007AFF] hover:bg-gray-50"
          >
            5 Meter Shot Goal
          </Button>

          <Button
            onClick={() => handleSelect("direct_shot_made")}
            className="w-full h-16 text-lg font-semibold rounded-3xl bg-white text-gray-900 border-2 border-gray-300 hover:border-[#007AFF] hover:bg-gray-50"
          >
            Direct Shot Goal
          </Button>

          <Button
            onClick={onClose}
            className="w-full h-12 text-sm font-medium rounded-3xl bg-gray-100 text-gray-900 hover:bg-gray-200 mt-4"
          >
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}