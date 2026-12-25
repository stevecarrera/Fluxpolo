import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const INSTALLED_KEY = "fluxpolo-app-installed";
// Older versions stored a timestamp here with a 7-day expiry; any value now means dismissed for good.
const DISMISSED_KEY = "install-prompt-dismissed";

export function InstallPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIPad, setIsIPad] = useState(false);
  const [isIPhone, setIsIPhone] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Detect iPad specifically
    const detectIPad = () => {
      const isIPadPlatform = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      const isIPadUserAgent = /iPad/.test(navigator.userAgent);
      return isIPadPlatform || isIPadUserAgent;
    };

    // Detect iPhone/iPod
    const detectIPhone = () => {
      return /iPhone|iPod/.test(navigator.userAgent);
    };

    // Detect Desktop (not mobile, not tablet)
    const detectDesktop = () => {
      const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      const isTablet = navigator.maxTouchPoints > 1 && navigator.platform === 'MacIntel';
      return !isMobileUA && !isTablet;
    };

    // Enhanced standalone detection (both media query and iOS property)
    const isInStandaloneMode = window.matchMedia("(display-mode: standalone)").matches ||
                              (window.navigator as any).standalone === true;
    
    const iPadDetected = detectIPad();
    const iPhoneDetected = detectIPhone();
    const desktopDetected = detectDesktop();
    
    setIsStandalone(isInStandaloneMode);
    setIsIPad(iPadDetected);
    setIsIPhone(iPhoneDetected);
    setIsDesktop(desktopDetected);

    // Debug logging
    console.log('[InstallPrompt] Detection:', {
      isIPad: iPadDetected,
      isIPhone: iPhoneDetected,
      isDesktop: desktopDetected,
      isStandalone: isInStandaloneMode,
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      maxTouchPoints: navigator.maxTouchPoints,
      displayMode: window.matchMedia("(display-mode: standalone)").matches,
      navigatorStandalone: (window.navigator as any).standalone
    });

    // Don't show prompt for iPad users (browser recommended due to PWA issues)
    if (iPadDetected) {
      console.log('[InstallPrompt] iPad detected - not showing install prompt (browser recommended)');
      return;
    }

    // Record a completed install permanently and hide the prompt
    const handleAppInstalled = () => {
      localStorage.setItem(INSTALLED_KEY, "true");
      setDeferredPrompt(null);
      setShowPrompt(false);
    };
    window.addEventListener("appinstalled", handleAppInstalled);
    const removeInstalledListener = () => window.removeEventListener("appinstalled", handleAppInstalled);

    // Don't show if already installed
    if (isInStandaloneMode || localStorage.getItem(INSTALLED_KEY) === "true") {
      console.log('[InstallPrompt] Already installed, not showing prompt');
      return removeInstalledListener;
    }

    // Dismissal is permanent. A value left by the old 7-day dismissal counts too.
    if (localStorage.getItem(DISMISSED_KEY)) {
      console.log('[InstallPrompt] Dismissed, not showing prompt');
      return removeInstalledListener;
    }

    // iPhone never fires beforeinstallprompt: show the manual guide after 3 seconds
    if (iPhoneDetected) {
      const timer = setTimeout(() => setShowPrompt(true), 3000);
      return () => {
        clearTimeout(timer);
        removeInstalledListener();
      };
    }

    // Desktop/Android: only prompt when the browser says the app can be installed.
    // Chrome, Edge and Android do not fire this once the app is installed.
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      if (localStorage.getItem(INSTALLED_KEY) === "true" || localStorage.getItem(DISMISSED_KEY)) return;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowPrompt(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      removeInstalledListener();
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      // The browser event can only be used once
      setDeferredPrompt(null);
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "permanent");
    setShowPrompt(false);
  };

  // Desktop/Android show only with a real browser install prompt
  if (!showPrompt || isStandalone || (!isIPhone && !deferredPrompt)) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 md:left-auto md:right-4 md:max-w-md">
      <Card className="relative p-4 shadow-lg border-primary/20">
        <div className="absolute top-2 right-2 flex items-center gap-1">
          {isIPhone && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-muted-foreground"
              onClick={handleDismiss}
            >
              Already installed / Don't show again
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={handleDismiss}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className={isIPhone ? "pt-6" : "pr-8"}>
          <h3 className="font-semibold text-lg mb-2">Install FluxPolo</h3>
          
          {isIPhone ? (
            <>
              <p className="text-sm text-muted-foreground mb-4">
                Get offline access and instant loading. Perfect for tracking games at the pool with no WiFi!
              </p>
              <div className="text-sm space-y-3">
                <p className="font-medium">To install on your iPhone:</p>
                <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
                  <li>
                    Tap the <strong>Share</strong> button 
                    <span className="inline-block mx-1 text-foreground">(⎙ icon at bottom)</span>
                  </li>
                  <li>Scroll down and tap <strong>"Add to Home Screen"</strong></li>
                  <li>Tap <strong>"Add"</strong> in the top-right</li>
                </ol>
                <p className="text-xs italic mt-2 text-muted-foreground">
                  The app icon will appear on your home screen for offline use
                </p>
                <Button variant="outline" size="sm" onClick={handleDismiss} className="mt-2">
                  Got it
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground mb-4">
                {isDesktop
                  ? "Install FluxPolo on your computer for quick access and a native app experience."
                  : "Get offline access and instant loading for tracking games anywhere!"}
              </p>
              <Button onClick={handleInstallClick} className="w-full">
                Install App
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
