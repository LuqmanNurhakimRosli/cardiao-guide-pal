import { Ban } from "lucide-react";
import { NOT_RUN_CLINIC_REASON } from "@/shared/cdss/engine";

/** U-06: encounters outside the Cardiology or INR Clinic produce no CDSS output. */
export function ClinicGateBanner({ clinic }: { clinic: string }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-[var(--clinical-alert)]/50 bg-[var(--clinical-alert-bg)] p-4"
    >
      <div className="flex items-start gap-2">
        <Ban className="mt-0.5 size-5 shrink-0 text-[var(--clinical-alert)]" />
        <div>
          <h3 className="text-sm font-bold text-[var(--clinical-alert)]">
            {NOT_RUN_CLINIC_REASON}
          </h3>
          <p className="mt-1 text-xs">
            Clinic for this encounter: <strong>{clinic || "not recorded"}</strong>. The AF CDSS runs
            only for Cardiology Clinic and INR Clinic encounters.
          </p>
        </div>
      </div>
    </div>
  );
}
