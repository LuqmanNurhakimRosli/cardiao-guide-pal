import type { ReactNode } from "react";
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

  if (docked) {
    return (
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">{children}</div>
        {open && (
          <aside
            aria-label={panelTitle}
            onKeyDown={(e) => {
              if (e.key === "Escape") onOpenChange(false);
            }}
            className="relative w-[min(420px,34vw)] shrink-0 overflow-y-auto border-l border-border bg-card animate-in slide-in-from-right motion-reduce:animate-none"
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
        )}
      </div>
    );
  }

  return (
    <>
      <div className="min-w-0 flex-1">{children}</div>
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
    </>
  );
}
