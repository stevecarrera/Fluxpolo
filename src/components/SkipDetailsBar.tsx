import { FastForward } from "lucide-react";
import { Button } from "@/components/ui/button";

interface SkipDetailsBarProps {
  onClick: () => void;
  label?: string;
}

/** Prominent Skip button shown at the top of optional stat-detail pop-ups. */
export function SkipDetailsBar({ onClick, label = "Skip Details" }: SkipDetailsBarProps) {
  return (
    <Button
      type="button"
      onClick={onClick}
      className="w-full h-12 rounded-2xl text-base font-bold gap-2 bg-skip text-skip-foreground hover:bg-skip/90 shadow-sm"
    >
      <FastForward className="h-5 w-5" />
      {label}
    </Button>
  );
}
