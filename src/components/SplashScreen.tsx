import { useEffect, useRef, useState } from "react";
import fluxLogo from "@/assets/flux-logo.png";

/** Shortest time the splash stays up, so it never reads as a flash. */
export const SPLASH_MIN_MS = 900;
/** Length of the fade out. */
export const SPLASH_FADE_MS = 300;

interface SplashScreenProps {
  /** True once the app behind the splash is ready to be shown. */
  ready?: boolean;
  /** Called after the splash has fully faded out, so it can be removed. */
  onComplete: () => void;
}

/**
 * Branded cover shown once while the app loads. It appears fully opaque at
 * once (so the app never shows through while it loads), stays up until
 * the app is ready and the minimum time has passed, then fades out as a single
 * piece and reports that it is done.
 */
export const SplashScreen = ({ ready = true, onComplete }: SplashScreenProps) => {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const leaving = ready && minTimePassed;

  useEffect(() => {
    const timer = window.setTimeout(() => setMinTimePassed(true), SPLASH_MIN_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => onCompleteRef.current(), SPLASH_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  return (
    <div
      data-app-splash
      role="status"
      aria-label="Loading Flux"
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-blue-900 to-blue-950 transition-opacity ease-out"
      style={{
        opacity: leaving ? 0 : 1,
        transitionDuration: `${SPLASH_FADE_MS}ms`,
        pointerEvents: leaving ? "none" : undefined,
      }}
    >
      <img src={fluxLogo} alt="" className="w-64 h-64" />
    </div>
  );
};
