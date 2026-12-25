import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SkipDetailsBar } from "@/components/SkipDetailsBar";
import { Button } from "@/components/ui/button";
import { Target, Wind, Shield } from "lucide-react";

interface ShotDetailDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (detail: "post_bar" | "wide" | "field_block" | "goalie_block" | "skip") => void;
  playerNumber: string;
  playerName: string;
}

export function ShotDetailDialog({
  open,
  onClose,
  onSelect,
  playerNumber,
  playerName,
}: ShotDetailDialogProps) {
  const handleSelect = (detail: "post_bar" | "wide" | "field_block" | "goalie_block" | "skip") => {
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
            <div className="text-sm text-muted-foreground mt-2">Where did the shot go?</div>
          </div>

          <SkipDetailsBar onClick={() => handleSelect("skip")} />

          <div className="grid grid-cols-2 gap-3">
            <Button
              onClick={() => handleSelect("post_bar")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Target className="h-6 w-6" />
              <span>Post/Bar</span>
            </Button>

            <Button
              onClick={() => handleSelect("wide")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Wind className="h-6 w-6" />
              <span>Wide</span>
            </Button>

            <Button
              onClick={() => handleSelect("field_block")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Shield className="h-6 w-6" />
              <span>Field Block</span>
            </Button>

            <Button
              onClick={() => handleSelect("goalie_block")}
              size="lg"
              className="h-20 flex flex-col gap-2"
              variant="outline"
            >
              <Shield className="h-6 w-6" />
              <span>Goalie Block</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
