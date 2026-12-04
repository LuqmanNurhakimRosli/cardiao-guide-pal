import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { saveEncounterAnswer } from "@/shared/cdss/server.functions";
import type { ValveConfirmation } from "@/shared/cdss/types";

type Answer =
  | { question: "af_confirmed"; answer: boolean }
  | { question: "valve_confirmation"; answer: ValveConfirmation }
  | { question: "af_symptoms_persistent"; answer: boolean };

/** Saves an encounter answer (Supabase + audit) and reloads the page data so the CDSS re-runs. */
export function useEncounterAnswer(patientId: string) {
  const save = useServerFn(saveEncounterAnswer);
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(a: Answer): Promise<boolean> {
    setSaving(true);
    setError(null);
    try {
      await save({ data: { patient_id: patientId, ...a } });
      await router.invalidate();
      return true;
    } catch {
      setError("Could not save the answer. Check your connection and try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }
  return { submit, saving, error };
}
