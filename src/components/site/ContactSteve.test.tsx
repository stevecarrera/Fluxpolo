import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContactSteveButton } from "./ContactSteve";
import { CONTACT_EMAIL, CONTACT_GMAIL_URL, CONTACT_MAILTO } from "@/lib/contact";

const setClipboard = (value: unknown) =>
  Object.defineProperty(navigator, "clipboard", { configurable: true, value });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setClipboard(undefined);
  // jsdom has no execCommand of its own; remove the test stub.
  delete (document as { execCommand?: unknown }).execCommand;
});

const openDialog = () => {
  render(<ContactSteveButton className="btn" />);
  const trigger = screen.getByRole("link", { name: "Contact Steve" });
  fireEvent.click(trigger);
  return trigger;
};

describe("Contact Steve", () => {
  it("uses the exact address already in the codebase", () => {
    expect(CONTACT_EMAIL).toBe("stevegcarrera@gmail.com");
    expect(CONTACT_MAILTO).toBe("mailto:stevegcarrera@gmail.com");
    expect(CONTACT_GMAIL_URL).toBe("https://mail.google.com/mail/?view=cm&to=stevegcarrera%40gmail.com");
  });

  it("renders the trigger as a real mailto link and keeps the dialog closed until clicked", () => {
    render(<ContactSteveButton className="btn" />);
    expect(screen.getByRole("link", { name: "Contact Steve" })).toHaveAttribute("href", CONTACT_MAILTO);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the dialog instead of following the mailto link, and shows the exact email", () => {
    render(<ContactSteveButton />);
    const trigger = screen.getByRole("link", { name: "Contact Steve" });
    const notPrevented = fireEvent.click(trigger);
    expect(notPrevented).toBe(false);
    const dialog = screen.getByRole("dialog", { name: "Contact Steve" });
    expect(dialog).toHaveTextContent(CONTACT_EMAIL);
    expect(dialog.closest(".fp-contact")).not.toBeNull();
  });

  it("links to the mail app and to Gmail", () => {
    openDialog();
    expect(screen.getByRole("link", { name: "Open Mail App" })).toHaveAttribute("href", CONTACT_MAILTO);
    const gmail = screen.getByRole("link", { name: "Open in Gmail" });
    expect(gmail).toHaveAttribute("href", CONTACT_GMAIL_URL);
    expect(gmail).toHaveAttribute("target", "_blank");
    expect(gmail).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("copies the email, shows Copied! politely, then goes back after about 2 seconds", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Copy Email" }));
    const copied = await screen.findByText("Copied!");
    expect(writeText).toHaveBeenCalledWith(CONTACT_EMAIL);
    expect(copied).toHaveAttribute("aria-live", "polite");
    act(() => { vi.advanceTimersByTime(2100); });
    expect(screen.getByRole("button", { name: "Copy Email" })).toBeInTheDocument();
  });

  it("falls back to the older copy command when the clipboard is unavailable", async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error("denied")) });
    const execCommand = vi.fn().mockReturnValue(true);
    document.execCommand = execCommand;
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Copy Email" }));
    expect(await screen.findByText("Copied!")).toBeInTheDocument();
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea")).toBeNull();
  });

  it("closes with the close button and with Escape", async () => {
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "Contact Steve" })).toHaveFocus();
    fireEvent.click(screen.getByRole("link", { name: "Contact Steve" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
