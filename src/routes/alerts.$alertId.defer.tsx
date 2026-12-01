import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { loadConfirmedEncounter } from "@/pages/alerts/loadConfirmedEncounter";
import { AlertDeferPage } from "@/pages/alerts/defer";

const searchSchema = z.object({ p: z.string().optional() });

export const Route = createFileRoute("/alerts/$alertId/defer")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ p: search.p }),
  loader: async ({ deps, params }) => {
    const current = await loadConfirmedEncounter(deps.p);
    const all = [...current.cdss.alerts, ...current.cdss.reminders];
    const alert = all.find((a) => a.id === params.alertId);
    return { current, alert };
  },
  component: AlertDeferRouteComponent,
});

function AlertDeferRouteComponent() {
  const { current, alert } = Route.useLoaderData();
  return <AlertDeferPage current={current} alert={alert} />;
}
