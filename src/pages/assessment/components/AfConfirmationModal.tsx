import { useRef } from "react";
import { Button } from "@/shared/components/ui/button";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog";
import type { AfEvidence } from "@/shared/cdss/types";
import { AlertTriangle } from "lucide-react";

/**
 * AF Confirmation nudge (Stage 2 of the AF-CDSS workflow).
 * Shown when AF evidence exists but the clinician has not yet confirmed
 * or rejected the diagnosis. An answer is required: Esc and outside clicks do not dismiss it,
 * focus is trapped inside and the rest of the page is inert while it is open.
 */
export function AfConfirmationModal({
  open,
  evidence,
  error,
  onConfirm,
  onReject,
}: {
  open: boolean;
  evidence: AfEvidence[];
  error?: string | null;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open={open}>
      <AlertDialogContent
        className="max-h-[90dvh] max-w-md overflow-y-auto rounded-lg border-border bg-card p-5"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          confirmRef.current?.focus();
        }}
        // Esc is ignored here; preventDefault also stops the side panel's Esc handler.
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="size-5 text-[var(--clinical-warn)]" />
          <AlertDialogTitle className="text-base font-bold">AF Evidence Detected</AlertDialogTitle>
        </div>
        <AlertDialogDescription className="text-sm text-muted-foreground">
          The system found evidence of Atrial Fibrillation from multiple EMR sources. Please confirm
          the diagnosis before proceeding. Rejecting will terminate the CDSS workflow for this
          encounter.
        </AlertDialogDescription>
        <ul className="space-y-1 rounded border border-border bg-background p-2">
          {evidence.map((e, i) => (
            <li key={i} className="flex items-center gap-2 text-xs">
              <span className="font-mono text-xs text-muted-foreground">{e.source}</span>
              <span>{e.value}</span>
            </li>
          ))}
        </ul>
        {error && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="h-11 min-w-28" onClick={onReject}>
            Reject AF
          </Button>
          <Button ref={confirmRef} className="h-11 min-w-28" onClick={onConfirm}>
            Confirm AF
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
