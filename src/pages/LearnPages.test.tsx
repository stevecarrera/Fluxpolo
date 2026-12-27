import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Learn from "./Learn";
import LearnPost from "./LearnPost";
import { CONTACT_EMAIL, CONTACT_MAILTO } from "@/lib/contact";
import { capturePrerendered } from "@/lib/prerenderedData";
import { FOOTER_COPY } from "@/lib/siteContent";

const db = vi.hoisted(() => ({ list: [] as unknown[], post: null as unknown, pending: false, fail: false }));

vi.mock("@/integrations/supabase/client", () => {
  const settle = (data: unknown) =>
    db.pending
      ? new Promise(() => {})
      : db.fail
        ? Promise.resolve({ data: null, error: { message: "network error" } })
        : Promise.resolve({ data, error: null });
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => settle(db.list),
    maybeSingle: () => settle(db.post),
  };
  return { supabase: { from: () => builder } };
});

const POSTS = [
  { slug: "how-to-track-stats", title: "How to Track Water Polo Stats", description: "Log each event as it happens." },
  { slug: "six-on-five", title: "Six on Five Basics", description: "Convert more power plays." },
  { slug: "no-description", title: "A Guide Without a Summary", description: null },
];

const POST = {
  id: "1",
  slug: "how-to-track-stats",
  title: "How to Track Water Polo Stats",
  description: "Log each event as it happens.",
  content_html: "<h1>How to Track Stats</h1><h2>Start simple</h2><p>Log each event as it happens.</p>",
  published_at: "2026-03-04T02:00:00Z",
};

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/learn" element={<Learn />} />
          <Route path="/learn/:slug" element={<LearnPost />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => { db.list = POSTS; db.post = POST; db.pending = false; db.fail = false; capturePrerendered(document, "/"); });
afterEach(() => {
  cleanup();
  document.head.querySelectorAll('meta[name="robots"]').forEach((el) => el.remove());
  document.getElementById("root")?.remove();
});

const robots = () => document.head.querySelector('meta[name="robots"]')?.getAttribute("content") ?? null;

// Puts a prebuilt guide page in the document, the way the published HTML arrives, and reads it before React renders.
const prebuildGuide = (slug: string) => {
  const root = document.createElement("div");
  root.id = "root";
  root.innerHTML = `<div class="fp-site" data-fp-prerendered="article"><article class="article"><h1>${POST.title}</h1><div class="article-body"><h2>Start simple</h2><p>Log each event as it happens.</p></div></article></div>`;
  document.body.appendChild(root);
  capturePrerendered(document, `/learn/${slug}`);
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 50));

const expectSharedShell = (container: HTMLElement) => {
  expect(container.querySelector(".fp-site")).not.toBeNull();
  const nav = container.querySelector("header.site-nav nav")!;
  const labels = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent?.trim());
  // The same items, in the same order, as the homepage nav.
  expect(labels).toEqual(["Features", "For Programs", "Guides", "Contact Steve", "Launch App \u2192"]);
  expect(within(nav as HTMLElement).getByRole("link", { name: "Features" })).toHaveAttribute("href", "/#features");
  expect(within(nav as HTMLElement).getByRole("link", { name: "For Programs" })).toHaveAttribute("href", "/#program");
  expect(container.querySelector("header.site-nav a.logo-link")).toHaveAttribute("href", "/");
  expect(within(nav as HTMLElement).getByRole("link", { name: "Guides" })).toHaveAttribute("href", "/learn");
  expect(within(nav as HTMLElement).getByRole("link", { name: /^Launch App/ })).toHaveAttribute("href", "/app");
  expect(within(nav as HTMLElement).getByRole("link", { name: "Contact Steve" })).toHaveAttribute("href", CONTACT_MAILTO);
  const footer = container.querySelector("footer.fp-foot")!;
  expect(footer).toHaveTextContent(FOOTER_COPY);
  expect(within(footer as HTMLElement).getByRole("link", { name: "Coaching Guides" })).toHaveAttribute("href", "/learn");
  expect(container.querySelectorAll("h1")).toHaveLength(1);
};

describe("/learn", () => {
  it("renders the shared shell, the heading block and one bordered card per guide", async () => {
    const { container } = renderAt("/learn");
    expect(await screen.findByRole("heading", { level: 2, name: POSTS[0].title })).toBeInTheDocument();
    expectSharedShell(container);
    expect(screen.getByRole("heading", { level: 1, name: "Water Polo Coaching Guides" })).toBeInTheDocument();
    expect(container.querySelector(".page-head .k")).toHaveTextContent(/01\s+\/\s+Coaching Guides/);
    const cards = Array.from(container.querySelectorAll(".guide-grid .guide-card"));
    expect(cards).toHaveLength(3);
    expect(cards.map((card) => card.querySelector(".num b")?.textContent)).toEqual(["01", "02", "03"]);
    expect(cards[0].querySelector("a")).toHaveAttribute("href", "/learn/how-to-track-stats");
    expect(cards[0]).toHaveTextContent("Log each event as it happens.");
    expect(cards[0].querySelector(".more")).toHaveTextContent("Read guide");
    expect(cards[2].querySelector("p")).toBeNull();
  });
  it("shows placeholders in the same grid while loading", () => {
    db.pending = true;
    const { container } = renderAt("/learn");
    expect(container.querySelectorAll(".guide-grid .guide-card.is-skeleton")).toHaveLength(3);
    expectSharedShell(container);
  });
  it("shows the empty state when there are no guides", async () => {
    db.list = [];
    const { container } = renderAt("/learn");
    expect(await screen.findByText("No guides yet. Check back soon.")).toBeInTheDocument();
    expect(container.querySelector(".guide-grid")).toBeNull();
  });
  it("opens the contact dialog from the top bar", async () => {
    const { container } = renderAt("/learn");
    await screen.findByRole("heading", { level: 2, name: POSTS[0].title });
    fireEvent.click(container.querySelector("header.site-nav a.contact")!);
    expect(screen.getByRole("dialog", { name: "Contact Steve" })).toHaveTextContent(CONTACT_EMAIL);
  });
});

describe("/learn/:slug", () => {
  it("renders the article layout with the back link, byline, body and closing call to action", async () => {
    const { container } = renderAt("/learn/how-to-track-stats");
    expect(await screen.findByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    expectSharedShell(container);
    expect(screen.getByRole("link", { name: "\u2190 All Coaching Guides" })).toHaveAttribute("href", "/learn");
    const byline = container.querySelector(".byline")!;
    expect(byline).toHaveTextContent("March 4, 2026");
    expect(byline).toHaveTextContent("by Steve Carrera");
    expect(byline.querySelector("time")).toHaveAttribute("datetime", POST.published_at);
    const body = container.querySelector(".article .article-body")!;
    expect(body.querySelector("h1")).toBeNull();
    expect(body.querySelector("h2")).toHaveTextContent("Start simple");
    expect(body).toHaveTextContent("Log each event as it happens.");

    const cta = container.querySelector(".cta-band") as HTMLElement;
    expect(within(cta).getByRole("link", { name: /^Get Started/ })).toHaveAttribute("href", "/app/auth");
    expect(cta.textContent).not.toMatch(/free|pricing|credit card|\u2014/i);
    fireEvent.click(within(cta).getByRole("link", { name: "Contact Steve" }));
    expect(screen.getByRole("dialog", { name: "Contact Steve" })).toHaveTextContent(CONTACT_EMAIL);
  });
  it("shows a not found state without the call to action", async () => {
    db.post = null;
    const { container } = renderAt("/learn/missing");
    expect(await screen.findByRole("heading", { level: 1, name: "Guide not found" })).toBeInTheDocument();
    expect(container.querySelector(".cta-band")).toBeNull();
    expectSharedShell(container);
  });
});

describe("/learn/:slug robots", () => {
  it("never carries noindex while the guide is loading", async () => {
    db.pending = true;
    const { container } = renderAt("/learn/how-to-track-stats");
    await tick();
    expect(container.querySelector(".article-skeleton")).not.toBeNull();
    expect(robots()).not.toMatch(/noindex/);
  });

  it("never carries noindex when the lookup fails and there is no prebuilt guide", async () => {
    db.fail = true;
    renderAt("/learn/how-to-track-stats");
    await tick();
    await tick();
    // The visitor gets a finished state instead of a skeleton that never ends, and the page stays indexable.
    expect(await screen.findByRole("heading", { level: 1, name: "Guide not found" })).toBeInTheDocument();
    expect(document.querySelector(".article-skeleton")).toBeNull();
    expect(robots()).toBe("index, follow");
  });

  it("treats a missing slug as a missing guide and shows not found", async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={["/learn"]}>
          <Routes>
            <Route path="/learn" element={<LearnPost />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Guide not found" })).toBeInTheDocument();
    expect(document.querySelector(".article-skeleton")).toBeNull();
    expect(robots()).toBe("noindex, nofollow");
  });

  it("marks a genuinely missing guide noindex and shows not found", async () => {
    db.post = null;
    renderAt("/learn/made-up-slug");
    expect(await screen.findByRole("heading", { level: 1, name: "Guide not found" })).toBeInTheDocument();
    expect(robots()).toBe("noindex, nofollow");
  });

  it("keeps a prebuilt guide and stays indexable when the refresh comes back empty", async () => {
    prebuildGuide(POST.slug);
    db.post = null;
    const { container } = renderAt(`/learn/${POST.slug}`);
    const view = within(container);
    expect(await view.findByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    await tick();
    await tick();
    expect(view.getByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    expect(view.queryByRole("heading", { level: 1, name: "Guide not found" })).toBeNull();
    expect(robots()).toBe("index, follow");
  });

  it("keeps a prebuilt guide and stays indexable when the refresh fails", async () => {
    prebuildGuide(POST.slug);
    db.fail = true;
    const { container } = renderAt(`/learn/${POST.slug}`);
    const view = within(container);
    expect(await view.findByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    await tick();
    await tick();
    expect(view.getByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    expect(robots()).toBe("index, follow");
  });

  it("keeps a loaded guide indexable", async () => {
    renderAt("/learn/how-to-track-stats");
    expect(await screen.findByRole("heading", { level: 1, name: POST.title })).toBeInTheDocument();
    expect(robots()).toBe("index, follow");
  });
});
