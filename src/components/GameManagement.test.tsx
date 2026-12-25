import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameManagement } from "./GameManagement";

const { navigate, from } = vi.hoisted(() => ({ navigate: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "coach" } }) }));
vi.mock("@/hooks/useTeamAccess", () => ({ useTeamAccess: () => ({ team: { id: "team" }, loading: false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("react-router-dom", () => ({ useNavigate: () => navigate }));
vi.mock("@/components/ui/calendar", () => ({ Calendar: ({ onSelect }: any) => <button onClick={() => onSelect(new Date(2026, 11, 19))}>Choose test date</button> }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, onValueChange }: any) => <div><button onClick={() => onValueChange("opponent")}>Choose test opponent</button>{children}</div>,
  SelectContent: () => null, SelectItem: () => null,
  SelectTrigger: ({ children }: any) => <div>{children}</div>, SelectValue: () => null,
}));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  from.mockImplementation((table: string) => ({
    insert: () => table === "games"
      ? { select: () => ({ single: async () => ({ data: { id: "new-game" }, error: null }) }) }
      : Promise.resolve({ error: null }),
  }));
});
afterEach(cleanup);

async function createGame(saved: boolean) {
  localStorage.setItem("fluxpolo_quick_mode:coach", String(saved));
  render(<GameManagement opponents={[{ id: "opponent", name: "Opponent" }]} />);
  fireEvent.click(screen.getAllByRole("button", { name: "Choose test opponent" })[0]);
  fireEvent.click(screen.getByRole("button", { name: "mm/dd/yyyy" }));
  fireEvent.click(screen.getByRole("button", { name: "Choose test date" }));
  fireEvent.click(screen.getByRole("button", { name: "Create Game" }));
  return within(await screen.findByRole("alertdialog"));
}

describe("new game scoring mode", () => {
  it.each([true, false])("preselects saved Quick Mode = %s", async (saved) => {
    const dialog = await createGame(saved);
    expect(dialog.getByRole("radio", { name: saved ? "Quick Mode" : "Detailed Mode" })).toHaveAttribute("aria-checked", "true");
  });

  it.each(["Later", "Start Scoring Now"])("saves Quick Mode only when %s is tapped", async (action) => {
    const dialog = await createGame(false);
    fireEvent.click(dialog.getByRole("radio", { name: "Quick Mode" }));
    expect(localStorage.getItem("fluxpolo_quick_mode:coach")).toBe("false");
    fireEvent.click(dialog.getByRole("button", { name: action }));
    expect(localStorage.getItem("fluxpolo_quick_mode:coach")).toBe("true");
    if (action === "Start Scoring Now") {
      expect(navigate).toHaveBeenCalledWith("/app");
      expect(localStorage.getItem("selectedGameId")).toBe("new-game");
    } else expect(navigate).not.toHaveBeenCalled();
  });

  it("saves Detailed Mode and never clears the selection when tapped again", async () => {
    const dialog = await createGame(true);
    const detailed = dialog.getByRole("radio", { name: "Detailed Mode" });
    fireEvent.click(detailed);
    fireEvent.click(detailed);
    expect(detailed).toHaveAttribute("aria-checked", "true");
    fireEvent.click(dialog.getByRole("button", { name: "Later" }));
    expect(localStorage.getItem("fluxpolo_quick_mode:coach")).toBe("false");
  });
});