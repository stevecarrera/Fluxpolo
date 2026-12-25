import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

interface EditOpponentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opponent: { id: string; name: string } | null;
  onSave: (id: string, newName: string) => Promise<void>;
}

export function EditOpponentDialog({
  open,
  onOpenChange,
  opponent,
  onSave,
}: EditOpponentDialogProps) {
  const [newName, setNewName] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleOpenChange = (open: boolean) => {
    if (open && opponent) {
      setNewName(opponent.name);
    } else {
      setNewName("");
    }
    onOpenChange(open);
  };

  const handleSave = async () => {
    if (!opponent || !newName.trim() || newName.trim() === opponent.name) return;
    
    setIsLoading(true);
    try {
      await onSave(opponent.id, newName.trim());
      onOpenChange(false);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Opponent</DialogTitle>
          <DialogDescription>
            Update the opponent name. This will also update all associated games.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="opponent-name">Opponent Name</Label>
            <Input
              id="opponent-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter opponent name"
              disabled={isLoading}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={isLoading || !newName.trim() || newName.trim() === opponent?.name}
          >
            {isLoading ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
