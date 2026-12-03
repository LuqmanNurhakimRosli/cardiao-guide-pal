import { Skeleton } from "@/shared/components/ui/skeleton";

/** Content-area placeholder shown inside the app shell while a page loads. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" className="space-y-4 p-4 md:p-6">
      <p role="status" aria-live="polite" className="sr-only">
        Loading…
      </p>
      <Skeleton className="h-32 w-full rounded-xl motion-reduce:animate-none" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-40 rounded-xl motion-reduce:animate-none" />
        <Skeleton className="h-40 rounded-xl motion-reduce:animate-none" />
        <Skeleton className="h-40 rounded-xl motion-reduce:animate-none" />
      </div>
    </div>
  );
}
