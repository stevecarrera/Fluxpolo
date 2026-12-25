import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { SkipDetailsBar } from "@/components/SkipDetailsBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface OpponentCapDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (opponentCapNumber: number | null) => void;
  statLabel: string;
  required?: boolean;
}

export function OpponentCapDialog({
  open,
  onClose,
  onSubmit,
  statLabel,
  required = false,
}: OpponentCapDialogProps) {
  const [capNumber, setCapNumber] = useState("");

  const handleCapChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "");
    if (value === "" || (parseInt(value) >= 1 && parseInt(value) <= 99)) {
      setCapNumber(value);
    }
  };

  const handleSubmit = () => {
    const cap = capNumber ? parseInt(capNumber) : null;
    if (required && !cap) return;
    onSubmit(cap);
    setCapNumber("");
  };

  const handleSkip = () => {
    onSubmit(null);
    setCapNumber("");
  };

  const handleClose = () => {
    setCapNumber("");
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (isOpen) return; if (required) return; handleClose(); }}>
      <DialogContent className="max-w-[320px] rounded-3xl p-6">
        <DialogHeader className="space-y-2">
          <DialogTitle className="text-center text-xl font-bold">
            Who shot it?
          </DialogTitle>
          <DialogDescription className="text-center text-sm text-muted-foreground">
            Recording: {statLabel}
          </DialogDescription>
        </DialogHeader>

        {!required && <SkipDetailsBar onClick={handleSkip} />}

        <div className="space-y-4 pt-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-muted-foreground">
              Opponent Cap #{required ? " (required)" : ""}
            </label>
            <Input
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              value={capNumber}
              onChange={handleCapChange}
              placeholder="1-99"
              className="text-center text-2xl font-bold h-14 rounded-2xl"
              autoFocus
            />
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              onClick={handleSubmit}
              disabled={required && !capNumber}
              className="flex-1 h-12 rounded-2xl font-semibold bg-[#007AFF] hover:bg-[#0066DD]"
            >
              Done
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
