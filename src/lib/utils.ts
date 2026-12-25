import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isIPadPWA(): boolean {
  if (typeof window === 'undefined') return false;
  
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches 
    || (window.navigator as any).standalone === true;
  const isIPad = /iPad|Macintosh/.test(navigator.userAgent) 
    && navigator.maxTouchPoints > 1;
  
  return isStandalone && isIPad;
}
