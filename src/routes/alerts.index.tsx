import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { AlertsPage } from "@/pages/alerts";
import { loadConfirmedEncounter } from "@/pages/alerts/loadConfirmedEncounter";

const searchSchema = z.object({ p: z.string().optional() });

export const Route = createFileRoute("/alerts/")({
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ p: search.p }),
  loader: async ({ deps }) => ({ current: await loadConfirmedEncounter(deps.p) }),
  component: AlertsRouteComponent,
});

function AlertsRouteComponent() {
  const { current } = Route.useLoaderData();
  return <AlertsPage current={current} />;
}
