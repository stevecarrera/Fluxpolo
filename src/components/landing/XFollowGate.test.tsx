import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import XFollowGate from "./XFollowGate";
import { STORAGE_KEY } from "@/lib/xFollowGate";

beforeEach(() => { localStorage.clear(); document.body.style.overflow = "auto"; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.overflow = ""; });
const renderGate = () => render(<div className="fp-landing"><XFollowGate /></div>);
const follow = () => screen.getByRole("link", { name: "1. Follow @stevecarrera on X" });
const confirm = () => screen.getByRole("button", { name: "2. I followed, open the site" });
// Avoid opening an external site in jsdom without interfering with React's click handler.
const clickFollow = () => {
  follow().addEventListener("click", (event) => event.preventDefault(), { once: true });
  fireEvent.click(follow());
};

describe("XFollowGate", () => {
  it("initially disables Step 2 and locks body scrolling", () => {
    renderGate();
    expect(confirm()).toBeDisabled();
    expect(confirm()).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("dialog", { name: "Follow on X to continue." })).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(confirm());
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("enables Step 2 after the exact follow link is clicked, including when returning", () => {
    renderGate();
    expect(follow()).toHaveAttribute("href", "https://x.com/intent/follow?screen_name=stevecarrera");
    expect(follow()).toHaveAttribute("target", "_blank");
    expect(follow()).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.focus(window);
    fireEvent(document, new Event("visibilitychange"));
    expect(confirm()).toBeDisabled();
    clickFollow();
    fireEvent.focus(window);
    fireEvent(document, new Event("visibilitychange"));
    expect(confirm()).toBeEnabled();
    expect(follow()).toHaveClass("is-done");
  });
  it("unlocks persistently, removes the dialog and restores scrolling", () => {
    renderGate();
    clickFollow();
    fireEvent.click(confirm());
    expect(localStorage.getItem(STORAGE_KEY)).toBe("1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("auto");
  });
  it("allows entry even when writing storage is blocked", () => {
    renderGate();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Blocked"); });
    clickFollow();
    fireEvent.click(confirm());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("auto");
  });
  it("does not dismiss on Escape or outside click and restores scroll on unmount", () => {
    const { unmount } = renderGate();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.pointerDown(document.body);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    unmount();
    expect(document.body.style.overflow).toBe("auto");
  });
});