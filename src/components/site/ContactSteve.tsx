import { useEffect, useRef, useState, type AnchorHTMLAttributes, type MouseEvent, type RefObject } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CONTACT_EMAIL, CONTACT_GMAIL_URL, CONTACT_LABEL, CONTACT_MAILTO, CONTACT_SUBTITLE } from "@/lib/contact";
import "./site.css";

type CopyState = "idle" | "copied" | "failed";
const COPIED_MS = 2000;

async function copyText(text: string, host: HTMLElement | null): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the older copy command.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.setAttribute("aria-hidden", "true");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.opacity = "0";
    // Inside the dialog, so its focus trap does not pull focus away before the copy.
    (host ?? document.body).appendChild(area);
    area.focus();
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

interface ContactSteveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The element that opened the dialog. Focus goes back to it when the dialog closes. */
  returnFocusRef?: RefObject<HTMLElement>;
}

export function ContactSteveDialog({ open, onOpenChange, returnFocusRef }: ContactSteveDialogProps) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const cardRef = useRef<HTMLDivElement>(null);
  const copyButtonRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) {
      clearTimeout(timer.current);
      setCopyState("idle");
    }
  }, [open]);

  const handleCopy = async () => {
    const ok = await copyText(CONTACT_EMAIL, cardRef.current);
    copyButtonRef.current?.focus();
    setCopyState(ok ? "copied" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState("idle"), COPIED_MS);
  };

  const copyLabel = copyState === "copied" ? "Copied!" : copyState === "failed" ? "Could not copy" : "Copy Email";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <div className="fp-contact">
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="card" ref={cardRef} onCloseAutoFocus={() => returnFocusRef?.current?.focus()}>
            <Dialog.Close className="close" aria-label="Close">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="1.75" fill="none" />
              </svg>
            </Dialog.Close>
            <div className="k">
              <span className="sq" aria-hidden="true" />
              Get in touch
            </div>
            <Dialog.Title className="title">{CONTACT_LABEL}</Dialog.Title>
            <Dialog.Description className="subtitle">{CONTACT_SUBTITLE}</Dialog.Description>
            <p className="email">{CONTACT_EMAIL}</p>
            <div className="actions">
              <a className="act primary" href={CONTACT_MAILTO}>
                Open Mail App
              </a>
              <a className="act" href={CONTACT_GMAIL_URL} target="_blank" rel="noopener noreferrer">
                Open in Gmail
              </a>
              <button
                type="button"
                ref={copyButtonRef}
                className={`act${copyState === "copied" ? " is-done" : ""}`}
                onClick={handleCopy}
              >
                <span aria-live="polite">{copyLabel}</span>
              </button>
            </div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type ContactSteveButtonProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">;

/** A real mailto link, so it works without JavaScript; with it, the click opens the contact dialog. */
export function ContactSteveButton({ children, onClick, ...rest }: ContactSteveButtonProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLAnchorElement>(null);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    event.preventDefault();
    setOpen(true);
  };

  return (
    <>
      <a {...rest} ref={triggerRef} href={CONTACT_MAILTO} onClick={handleClick}>
        {children ?? CONTACT_LABEL}
      </a>
      <ContactSteveDialog open={open} onOpenChange={setOpen} returnFocusRef={triggerRef} />
    </>
  );
}
