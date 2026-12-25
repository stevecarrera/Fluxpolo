import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Landing from "./Landing";
import { STORAGE_KEY } from "@/lib/xFollowGate";
import { CONTACT_EMAIL, CONTACT_GMAIL_URL, CONTACT_MAILTO } from "@/lib/contact";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("@/components/landing/DeviceShowcase", () => ({ default: () => <div>Device showcase</div> }));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  Object.defineProperty(document, "referrer", { configurable: true, value: "" });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const renderLanding = (path = "/") => {
  window.history.replaceState({}, "", path);
  return render(<MemoryRouter initialEntries={[path]}><Landing /></MemoryRouter>);
};

describe("Landing follow gate", () => {
  it("is absent for a direct visit", () => {
    renderLanding();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("is present for ?ref=x", () => {
    renderLanding("/?ref=x");
    expect(screen.getByRole("dialog", { name: "Follow on X to continue." })).toBeInTheDocument();
  });
  it("does not return after unlocking, including a remount", () => {
    const { unmount, rerender } = renderLanding("/?ref=x");
    const link = screen.getByRole("link", { name: "1. Follow @stevecarrera on X" });
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(link);
    fireEvent.click(screen.getByRole("button", { name: "2. I followed, open the site" }));
    rerender(<MemoryRouter><Landing /></MemoryRouter>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();
    renderLanding("/?ref=x");
    expect(localStorage.getItem(STORAGE_KEY)).toBe("1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("handles denied access to the localStorage property", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => { throw new Error("Denied"); });
    renderLanding("/?ref=x");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it.each(["/app", "/app/stats", "/app/settings", "/app/auth"])("does not mount Landing or its gate on %s", (path) => {
    window.history.replaceState({}, "", `${path}?ref=x`);
    render(
      <MemoryRouter initialEntries={[`${path}?ref=x`]}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app/*" element={<div>In-app page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("In-app page")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Device showcase")).not.toBeInTheDocument();
  });
});

describe("Landing links to the coaching guides", () => {
  it("has a Guides link to /learn in the top nav, between For Programs and Contact Steve", () => {
    const { container } = renderLanding();
    const links = Array.from(container.querySelectorAll("header.site-nav nav a"));
    const labels = links.map((link) => link.textContent?.trim());
    const guides = screen.getByRole("link", { name: /^Guides$/ });
    expect(guides).toHaveAttribute("href", "/learn");
    expect(links).toContain(guides);
    expect(labels.indexOf("Guides")).toBe(labels.indexOf("For Programs") + 1);
    expect(labels.indexOf("Contact Steve")).toBe(labels.indexOf("Guides") + 1);
  });
  it("labels the footer link Coaching Guides", () => {
    renderLanding();
    expect(screen.getByRole("link", { name: "Coaching Guides" })).toHaveAttribute("href", "/learn");
    expect(screen.queryByRole("link", { name: "Resources" })).not.toBeInTheDocument();
  });
});

describe("Landing top nav", () => {
  it("uses the shared nav with the same items and order as the guides pages", () => {
    const { container } = renderLanding();
    expect(container.querySelectorAll("header")).toHaveLength(1);
    const links = Array.from(container.querySelectorAll("header.site-nav nav a"));
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      "Features", "For Programs", "Guides", "Contact Steve", "Launch App \u2192",
    ]);
    expect(links.map((a) => a.getAttribute("class"))).toEqual([null, "programs", "guides", "contact", "launch"]);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["#features", "#program", "/learn", CONTACT_MAILTO, "/app"]);
    expect(container.querySelector("header.site-nav a.logo-link")).toHaveAttribute("href", "/");
  });
  it("has the sections the nav links point to", () => {
    const { container } = renderLanding();
    expect(container.querySelector("section#features")).not.toBeNull();
    expect(container.querySelector("section#program")).not.toBeNull();
  });
});

describe("Landing scrolls to the section in the address", () => {
  const scrollIntoView = vi.fn();
  let reducedMotion = false;
  beforeEach(() => {
    scrollIntoView.mockReset();
    reducedMotion = false;
    Element.prototype.scrollIntoView = scrollIntoView;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => { cb(0); return 1; });
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: reducedMotion && query.includes("reduce"), media: query, onchange: null,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    }) as unknown as MediaQueryList);
  });

  it.each(["features", "program"])("scrolls to #%s on arrival", (id) => {
    const { container } = renderLanding(`/#${id}`);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(scrollIntoView.mock.contexts[0]).toBe(container.querySelector(`#${id}`));
  });
  it("jumps without animation when reduced motion is on", () => {
    reducedMotion = true;
    renderLanding("/#program");
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });
  it("does not scroll without a hash or for a sign-in error hash", () => {
    renderLanding("/");
    expect(scrollIntoView).not.toHaveBeenCalled();
    cleanup();
    // The sign-in error redirect owns this hash; jsdom does not navigate, so only the scroll is checked.
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderLanding("/#error=access_denied&error_description=Denied");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
  it("still shows the follow gate when arriving with a section hash", () => {
    renderLanding("/?ref=x#features");
    expect(screen.getByRole("dialog", { name: "Follow on X to continue." })).toBeInTheDocument();
  });
});

describe("Landing Contact Steve", () => {
  it("renders all three Contact Steve triggers as real mailto links", () => {
    const { container } = renderLanding();
    const triggers = screen.getAllByRole("link", { name: "Contact Steve" });
    expect(triggers).toHaveLength(3);
    for (const trigger of triggers) expect(trigger).toHaveAttribute("href", CONTACT_MAILTO);
    expect(container.querySelector("header.site-nav nav")).toContainElement(triggers[0]);
    expect(container.querySelector(".hero .ctas")).toContainElement(triggers[1]);
    expect(container.querySelector(".band .ctas")).toContainElement(triggers[2]);
    expect(triggers[2]).toHaveAttribute("id", "contact");
  });
  it.each([0, 1, 2])("opens the contact dialog from trigger %i with the email and its actions", (index) => {
    renderLanding();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("link", { name: "Contact Steve" })[index]);
    const dialog = screen.getByRole("dialog", { name: "Contact Steve" });
    expect(dialog).toHaveTextContent(CONTACT_EMAIL);
    expect(screen.getByRole("link", { name: "Open Mail App" })).toHaveAttribute("href", CONTACT_MAILTO);
    expect(screen.getByRole("link", { name: "Open in Gmail" })).toHaveAttribute("href", CONTACT_GMAIL_URL);
    expect(screen.getByRole("button", { name: "Copy Email" })).toBeInTheDocument();
  });
  it("keeps the homepage footer text and links", () => {
    const { container } = renderLanding();
    const footer = container.querySelector("footer.fp-foot")!;
    expect(footer).toHaveTextContent("\u00a9 2026 FluxPolo. Built by Coach Steve Carrera, for water polo coaches.");
    expect(Array.from(footer.querySelectorAll("a")).map((a) => a.textContent)).toEqual([
      "Privacy Policy", "Terms of Service", "Coaching Guides",
    ]);
  });
});
