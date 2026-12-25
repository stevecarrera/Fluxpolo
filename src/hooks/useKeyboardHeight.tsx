import { useState, useEffect, useRef } from "react";

export interface KeyboardState {
  keyboardHeight: number;
  viewportHeight: number;
  viewportOffsetTop: number;
  isKeyboardVisible: boolean;
}

export function useKeyboardHeight(): KeyboardState {
  const [state, setState] = useState<KeyboardState>({
    keyboardHeight: 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
    viewportOffsetTop: 0,
    isKeyboardVisible: false,
  });
  
  const pollingIntervalRef = useRef<number | null>(null);
  const lastHeightRef = useRef(0);
  const stabilityCountRef = useRef(0);
  const unobstructedHeightRef = useRef(0);

  useEffect(() => {
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    
    if (!isMobile || !window.visualViewport) return;

    const updateViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return 0;
      // iPad Safari can shrink innerHeight along with the visual viewport. Keep
      // the last unobstructed height so the keyboard is still detected there.
      const focused = document.activeElement;
      const editing = focused instanceof HTMLElement &&
        (focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA' || focused.isContentEditable);
      if (!editing) {
        unobstructedHeightRef.current = Math.max(window.innerHeight, vv.height + vv.offsetTop);
      }
      const availableHeight = Math.max(window.innerHeight, unobstructedHeightRef.current);
      const keyboardHeight = availableHeight - (vv.height + vv.offsetTop);
      const isVisible = editing && keyboardHeight > 100;
      
      setState({
        keyboardHeight: isVisible ? keyboardHeight : 0,
        viewportHeight: vv.height,
        viewportOffsetTop: vv.offsetTop,
        isKeyboardVisible: isVisible,
      });
      
      return isVisible ? keyboardHeight : 0;
    };

    // Start polling (iOS only)
    const startPolling = () => {
      if (!isIOS || pollingIntervalRef.current) return;
      
      stabilityCountRef.current = 0;
      pollingIntervalRef.current = window.setInterval(() => {
        const currentHeight = updateViewport();
        
        // Stop polling if height has been stable for 3 checks
        if (currentHeight === lastHeightRef.current) {
          stabilityCountRef.current++;
          if (stabilityCountRef.current >= 3) {
            stopPolling();
          }
        } else {
          stabilityCountRef.current = 0;
        }
        
        lastHeightRef.current = currentHeight;
      }, 150); // Poll every 150ms
    };

    const stopPolling = () => {
      if (pollingIntervalRef.current) {
        clearInterval(pollingIntervalRef.current);
        pollingIntervalRef.current = null;
      }
    };

    // Handle focus with multiple measurement attempts
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        // Multiple measurements at different intervals
        updateViewport(); // Immediate
        setTimeout(updateViewport, 150); // Early
        setTimeout(updateViewport, 300); // Standard
        setTimeout(updateViewport, 500); // Late
        
        // Start polling for iOS
        if (isIOS) {
          startPolling();
        }
      }
    };

    // Handle blur - stop polling and reset
    const handleFocusOut = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        if (isIOS) {
          stopPolling();
        }
        // Give keyboard time to hide before resetting
        setTimeout(updateViewport, 300);
      }
    };

    // Initial check (helps with landscape initial load)
    setTimeout(updateViewport, 100);
    setTimeout(updateViewport, 500);

    // Set up event listeners
    window.visualViewport.addEventListener("resize", updateViewport);
    window.visualViewport.addEventListener("scroll", updateViewport);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);

    return () => {
      stopPolling();
      window.visualViewport?.removeEventListener("resize", updateViewport);
      window.visualViewport?.removeEventListener("scroll", updateViewport);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
    };
  }, []);

  return state;
}
