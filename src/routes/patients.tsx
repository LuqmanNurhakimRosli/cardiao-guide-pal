import { createFileRoute } from "@tanstack/react-router";
import { listPatientsPage } from "@/shared/cdss/server.functions";
import { directoryQuerySchema } from "@/shared/cdss/patientDirectory";
import { PatientsPage } from "@/pages/patients";

export const Route = createFileRoute("/patients")({
  validateSearch: directoryQuerySchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listPatientsPage({ data: deps }),
  component: PatientsRouteComponent,
});

function PatientsRouteComponent() {
  const directory = Route.useLoaderData();
  const search = Route.useSearch();
  return <PatientsPage directory={directory} search={search} />;
}
