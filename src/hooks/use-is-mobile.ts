"use client";

import { useEffect, useState } from "react";

/**
 * Returns true when the viewport is below Tailwind's `md` breakpoint (768px).
 *
 * Why a JS hook instead of pure CSS: some pages need to make logical
 * decisions based on screen size, not just style decisions. Example:
 * the orders board uses drag-and-drop which is genuinely bad on touch,
 * so we want to FORCE the list view on mobile, not just style it differently.
 *
 * Pure CSS can hide elements but can't change React state. So we observe
 * the viewport here and let consumers branch on the result.
 *
 * Server-side renders return `false` (desktop assumption). On mount we
 * read the real value. A tiny flash is possible on first paint; that's
 * the price for clean SSR.
 */
const MOBILE_MAX_WIDTH = 768; // Tailwind `md` breakpoint, exclusive

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < MOBILE_MAX_WIDTH);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  return isMobile;
}
