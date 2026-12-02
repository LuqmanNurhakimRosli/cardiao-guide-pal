import { redirect } from "@tanstack/react-router";
import { getPatientWithCdss, listPatients } from "@/shared/cdss/server.functions";

/**
 * U-02: alert review is only reachable once AF is confirmed for this encounter.
 * Otherwise the clinician is sent to the dashboard, where the AF confirmation prompt opens.
 */
export async function loadConfirmedEncounter(p?: string) {
  const patient_id = p ?? (await listPatients({ data: { limit: 1 } }))[0]?.patient_id;
  if (!patient_id) throw redirect({ to: "/patients" });
  const current = await getPatientWithCdss({ data: { patient_id } });
  if (current.cdss.status !== "complete") throw redirect({ to: "/", search: { p: patient_id } });
  return current;
}
