import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import fluxLogoBlack from "@/assets/flux-logo-black.png";
import { FOLLOW_URL, STORAGE_KEY, X_HANDLE } from "@/lib/xFollowGate";

export default function XFollowGate({ onUnlock }: { onUnlock?: () => void }) {
  const [open, setOpen] = useState(true);
  const [followClicked, setFollowClicked] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  useEffect(() => {
    const keepEnabled = () => {
      if (followClicked && document.visibilityState === "visible") setFollowClicked(true);
    };
    document.addEventListener("visibilitychange", keepEnabled);
    window.addEventListener("focus", keepEnabled);
    return () => {
      document.removeEventListener("visibilitychange", keepEnabled);
      window.removeEventListener("focus", keepEnabled);
    };
  }, [followClicked]);

  const unlock = () => {
    if (!followClicked) return;
    try { window.localStorage.setItem(STORAGE_KEY, "1"); } catch {
      // Still let this visitor in if persistent storage is unavailable.
    }
    setOpen(false);
    onUnlock?.();
  };

  return (
    <Dialog.Root open={open}>
      <Dialog.Overlay className="x-follow-overlay" />
      <Dialog.Content
        className="x-follow-card"
        aria-modal="true"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <img className="x-follow-logo" src={fluxLogoBlack} alt="FluxPolo" />
        <div className="x-follow-accent" aria-hidden="true" />
        <Dialog.Title className="x-follow-title">Follow on X to continue.</Dialog.Title>
        <Dialog.Description className="x-follow-description">
          One quick step for X visitors to check out FluxPolo.
        </Dialog.Description>
        <div className="x-follow-actions">
          <a
            className={`btn primary x-follow-button${followClicked ? " is-done" : ""}`}
            href={FOLLOW_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setFollowClicked(true)}
          >
            <span>1. Follow @{X_HANDLE} on X</span>
            {followClicked && <span aria-hidden="true">✓</span>}
          </a>
          <button className="btn secondary x-follow-button" disabled={!followClicked} aria-disabled={!followClicked} onClick={unlock}>
            2. I followed, open the site
          </button>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}