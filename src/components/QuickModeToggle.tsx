import { Zap, ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";

interface QuickModeToggleProps {
  quickMode: boolean;
  onChange: (value: boolean) => void;
  className?: string;
}

/** Compact Quick / Detailed control for the scoring screen. One tap anywhere flips it. */
export function QuickModeToggle({ quickMode, onChange, className }: QuickModeToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={quickMode}
      aria-label="Quick Mode"
      data-testid="quick-mode-toggle"
      onClick={() => onChange(!quickMode)}
      className={cn(
        "w-full flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2 min-h-[52px]",
        "text-left shadow-sm haptic-button touch-manipulation",
        className
      )}
    >
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Stat entry
        </span>
        <span className="block text-sm font-semibold truncate" data-testid="quick-mode-label">
          {quickMode ? "Quick Mode" : "Detailed Mode"}
        </span>
      </span>
      <span className="flex shrink-0 rounded-full bg-muted p-1" aria-hidden="true">
        <span
          className={cn(
            "flex items-center gap-1 rounded-full px-3 h-9 text-sm font-semibold transition-colors",
            quickMode ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          <Zap className="h-4 w-4" />
          Quick
        </span>
        <span
          className={cn(
            "flex items-center gap-1 rounded-full px-3 h-9 text-sm font-semibold transition-colors",
            !quickMode ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
          )}
        >
          <ListChecks className="h-4 w-4" />
          Detailed
        </span>
      </span>
    </button>
  );
}
