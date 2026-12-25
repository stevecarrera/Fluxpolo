import { useNavigate } from "react-router-dom";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Check, ChevronDown, Plus, Users } from "lucide-react";

interface TeamSwitcherProps {
  className?: string;
}

export function TeamSwitcher({ className }: TeamSwitcherProps) {
  const { team, teams, roleByTeamId, switchTeam } = useTeamAccess();
  const navigate = useNavigate();

  if (!team) return null;

  // If user only has one team, render a compact static label (no dropdown noise)
  if (teams.length <= 1) {
    return (
      <div className={`flex items-center gap-2 text-sm text-muted-foreground ${className ?? ""}`}>
        <Users className="h-4 w-4" />
        <span className="font-medium text-foreground truncate max-w-[140px] md:max-w-[220px]">
          {team.name}
        </span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={`gap-2 ${className ?? ""}`}>
          <Users className="h-4 w-4" />
          <span className="truncate max-w-[120px] md:max-w-[200px]">{team.name}</span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 bg-popover z-50">
        <DropdownMenuLabel>Switch team</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {teams.map((t) => {
          const isActive = t.id === team.id;
          const role = roleByTeamId[t.id];
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={async () => {
                if (!isActive) {
                  await switchTeam(t.id);
                  // Full reload so all team-scoped queries re-fetch cleanly
                  window.location.href = "/app";
                }
              }}
              className="flex items-start gap-2"
            >
              <div className="w-4 pt-0.5">
                {isActive && <Check className="h-4 w-4 text-primary" />}
              </div>
              <div className="flex flex-col flex-1 min-w-0">
                <span className="font-medium truncate">{t.name}</span>
                <span className="text-xs text-muted-foreground">
                  {t.level} · {t.season} · {role === "owner" ? "Owner" : "Collaborator"}
                </span>
              </div>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/app/settings#create-team")}>
          <Plus className="h-4 w-4 mr-2" />
          Create new team
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}