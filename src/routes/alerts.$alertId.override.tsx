import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { loadConfirmedEncounter } from "@/pages/alerts/loadConfirmedEncounter";
import { AlertOverridePage } from "@/pages/alerts/override";

const searchSchema = z.object({ p: z.string().optional() });

export const Route = createFileRoute("/alerts/$alertId/override")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ p: search.p }),
  loader: async ({ deps, params }) => {
    const current = await loadConfirmedEncounter(deps.p);
    const all = [...current.cdss.alerts, ...current.cdss.reminders];
    const alert = all.find((a) => a.id === params.alertId);
    return { current, alert };
  },
  component: AlertOverrideRouteComponent,
});

function AlertOverrideRouteComponent() {
  const { current, alert } = Route.useLoaderData();
  return <AlertOverridePage current={current} alert={alert} />;
}
