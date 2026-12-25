import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import { SplashScreen, SPLASH_MIN_MS, SPLASH_FADE_MS } from "./SplashScreen";

describe("SplashScreen", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("stays up for the minimum time even when the app is ready at once", () => {
    const onComplete = vi.fn();
    render(<SplashScreen ready onComplete={onComplete} />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS));
    expect(onComplete).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(SPLASH_FADE_MS - 1));
    expect(onComplete).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("waits for the app to be ready after the minimum time", () => {
    const onComplete = vi.fn();
    const { rerender } = render(<SplashScreen ready={false} onComplete={onComplete} />);
    act(() => vi.advanceTimersByTime(SPLASH_MIN_MS * 5));
    expect(onComplete).not.toHaveBeenCalled();
    rerender(<SplashScreen ready onComplete={onComplete} />);
    expect(onComplete).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(SPLASH_FADE_MS));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
