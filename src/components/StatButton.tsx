import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface StatButtonProps {
  label: string;
  onClick: () => void;
  variant?: "default" | "secondary" | "destructive";
}

export function StatButton({ label, onClick, variant = "default" }: StatButtonProps) {
  return (
    <Button
      onClick={onClick}
      size="lg"
      variant={variant}
      className={cn(
        "h-16 text-lg font-semibold rounded-3xl border-2 w-full",
        "haptic-button transition-all duration-200 ease-out",
        "bg-white text-gray-900 border-gray-300 hover:border-gray-400",
        "shadow-sm hover:shadow-md"
      )}
    >
      {label}
    </Button>
  );
}
