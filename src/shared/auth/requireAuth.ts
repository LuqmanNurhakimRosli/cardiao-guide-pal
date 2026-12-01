import { createMiddleware } from "@tanstack/react-start";
import { getRequest, setResponseStatus } from "@tanstack/react-start/server";

/**
 * Server-function middleware: rejects calls without a valid Supabase session (HTTP 401)
 * and exposes `context.user` and `context.db` (Supabase client acting as the clinician).
 */
export const requireAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { verifyBearer } = await import("./requireAuth.server");
  const session = await verifyBearer(getRequest()?.headers.get("authorization") ?? null);
  if (!session) {
    setResponseStatus(401);
    throw new Error("Unauthorized");
  }
  return next({ context: { user: session.user, db: session.db } });
});
