import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

let activeModalCount = 0;
let savedBodyOverflow = "";
let savedHtmlOverflow = "";
const savedMainOverflows = new Map<HTMLElement, string>();

function lockBackgroundScroll(): void {
  if (typeof document === "undefined") return;
  if (activeModalCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    document.querySelectorAll<HTMLElement>("main").forEach((el) => {
      savedMainOverflows.set(el, el.style.overflow);
      el.style.overflow = "hidden";
    });
  }
  activeModalCount += 1;
}

function unlockBackgroundScroll(): void {
  if (typeof document === "undefined") return;
  activeModalCount = Math.max(0, activeModalCount - 1);
  if (activeModalCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
    document.documentElement.style.overflow = savedHtmlOverflow;
    savedMainOverflows.forEach((prev, el) => {
      el.style.overflow = prev;
    });
    savedMainOverflows.clear();
  }
}

export interface ModalPortalProps {
  children: ReactNode;
  open?: boolean;
}

/**
 * Renders modal/drawer overlays directly into document.body (above Sidebar & Topbar)
 * and locks background scrolling on html, body, and <main> while mounted.
 */
export function ModalPortal({ children, open = true }: ModalPortalProps) {
  useEffect(() => {
    if (!open) return;
    lockBackgroundScroll();
    return () => {
      unlockBackgroundScroll();
    };
  }, [open]);

  if (!open) return null;
  if (typeof document === "undefined" || !document.body) {
    return <>{children}</>;
  }
  return createPortal(children, document.body);
}
