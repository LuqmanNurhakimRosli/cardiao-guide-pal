import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";

interface SplitPaneProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  panelTitle: string;
  panel: ReactNode;
  children: ReactNode;
}

export function SplitPane({ open, onOpenChange, panelTitle, panel, children }: SplitPaneProps) {
  const docked = useMediaQuery("(min-width: 1280px)");
  const phone = !useMediaQuery("(min-width: 768px)");
  const asideRef = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Docked mode: a user-opened panel takes focus and gives it back on close.
  // An auto-open on load has no focused opener (body), so focus is left alone.
  useEffect(() => {
    if (!docked) return;
    if (open) {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) {
        opener.current = active;
        asideRef.current?.focus();
      }
      return;
    }
    if (opener.current?.isConnected) opener.current.focus();
    opener.current = null;
  }, [open, docked]);

  // Esc closes the docked panel wherever focus is.
  useEffect(() => {
    if (!docked || !open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))
      )
        return;
      onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [docked, open, onOpenChange]);

  // children stay in the same wrapper/position in every layout so they never remount
  // when the media query resolves after first render; only the siblings change.
  return (
    <div className="flex min-h-0 flex-1">
      <div className={docked ? "min-w-0 flex-1 overflow-y-auto" : "min-w-0 flex-1"}>{children}</div>
      {docked ? (
        open && (
          <aside
            ref={asideRef}
            tabIndex={-1}
            aria-label={panelTitle}
            className="relative w-[min(420px,34vw)] focus:outline-none shrink-0 overflow-y-auto border-l border-border bg-card animate-in slide-in-from-right motion-reduce:animate-none"
          >
            <button
              type="button"
              aria-label="Close panel"
              onClick={() => onOpenChange(false)}
              className="absolute right-1 top-1 z-10 flex size-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" />
            </button>
            {panel}
          </aside>
        )
      ) : (
        <Sheet open={open} onOpenChange={onOpenChange}>
          <SheetContent
            side={phone ? "bottom" : "right"}
            // sheet.tsx's right variant caps width with sm:max-w-sm; lift it so the 440px width applies.
            className={
              phone ? "h-[85dvh] rounded-t-2xl p-0" : "w-[min(440px,90vw)] p-0 sm:max-w-none"
            }
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{panelTitle}</SheetTitle>
            </SheetHeader>
            <div className="h-full overflow-y-auto">{panel}</div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  );
}
