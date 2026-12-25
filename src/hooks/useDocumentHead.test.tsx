import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { CanonicalSync } from "../components/CanonicalSync";
import { useDocumentHead } from "./useDocumentHead";

const meta = (selector: string) => document.head.querySelector(selector)?.getAttribute("content") ?? null;
const jsonLd = () => document.head.querySelectorAll('script[type="application/ld+json"][data-fp-seo]');

afterEach(cleanup);

describe("useDocumentHead", () => {
  it("sets the title, description, canonical and social tags for an article", () => {
    renderHook(() =>
      useDocumentHead({
        title: "Fouls | FluxPolo",
        description: "About fouls.",
        canonicalUrl: "https://fluxpolo.com/learn/fouls",
        ogType: "article",
      }),
    );
    expect(document.title).toBe("Fouls | FluxPolo");
    expect(meta('meta[name="description"]')).toBe("About fouls.");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://fluxpolo.com/learn/fouls");
    expect(meta('meta[property="og:title"]')).toBe("Fouls | FluxPolo");
    expect(meta('meta[property="og:description"]')).toBe("About fouls.");
    expect(meta('meta[property="og:url"]')).toBe("https://fluxpolo.com/learn/fouls");
    expect(meta('meta[property="og:type"]')).toBe("article");
    expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(meta('meta[name="twitter:title"]')).toBe("Fouls | FluxPolo");
    expect(meta('meta[name="twitter:description"]')).toBe("About fouls.");
    expect(meta('meta[name="robots"]')).toBe("index, follow");
  });
  it("still works with only a title, and defaults og:type to website", () => {
    renderHook(() => useDocumentHead({ title: "Preview", robots: "noindex, nofollow" }));
    expect(document.title).toBe("Preview");
    expect(meta('meta[property="og:type"]')).toBe("website");
    expect(meta('meta[name="robots"]')).toBe("noindex, nofollow");
    expect(jsonLd()).toHaveLength(0);
  });
  it("replaces the structured data on change and removes it with the other tags on unmount", () => {
    const { rerender, unmount } = renderHook(({ headline }) => useDocumentHead({ title: headline, jsonLd: { "@type": "Article", headline } }), {
      initialProps: { headline: "One" },
    });
    expect(jsonLd()).toHaveLength(1);
    expect(JSON.parse(jsonLd()[0].textContent!)).toEqual({ "@type": "Article", headline: "One" });
    rerender({ headline: "Two" });
    expect(jsonLd()).toHaveLength(1);
    expect(JSON.parse(jsonLd()[0].textContent!).headline).toBe("Two");
    unmount();
    expect(jsonLd()).toHaveLength(0);
    expect(document.title).toBe("FluxPolo - Water Polo Stats Tracking");
    expect(meta('meta[property="og:title"]')).toBeNull();
    expect(meta('meta[name="robots"]')).toBeNull();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://fluxpolo.com/");
    expect(meta('meta[property="og:url"]')).toBe("https://fluxpolo.com/");
  });

  it("keeps canonical and og:url on the current page when navigating between routes", () => {
    const Guide = () => {
      useDocumentHead({
        title: "Fouls | FluxPolo",
        canonicalUrl: "https://fluxpolo.com/learn/fouls",
      });
      return <Link to="/privacy">Privacy</Link>;
    };
    const canonical = () => document.head.querySelector('link[rel="canonical"]')?.getAttribute("href");

    render(
      <MemoryRouter initialEntries={["/learn/fouls"]}>
        <CanonicalSync />
        <Routes>
          <Route path="/learn/:slug" element={<Guide />} />
          <Route path="/privacy" element={<Link to="/learn/fouls">Guide</Link>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(canonical()).toBe("https://fluxpolo.com/learn/fouls");
    fireEvent.click(screen.getByRole("link", { name: "Privacy" }));
    expect(canonical()).toBe("https://fluxpolo.com/privacy");
    expect(meta('meta[property="og:url"]')).toBe("https://fluxpolo.com/privacy");
    fireEvent.click(screen.getByRole("link", { name: "Guide" }));
    expect(canonical()).toBe("https://fluxpolo.com/learn/fouls");
    expect(meta('meta[property="og:url"]')).toBe("https://fluxpolo.com/learn/fouls");
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });
});
