import { createMiddleware } from "@tanstack/react-start";

/** Server-function middleware: gives handlers `context.db` and `context.user`. No login check. */
export const withDb = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { openSession } = await import("./serverDb.server");
  const session = openSession();
  return next({ context: { user: session.user, db: session.db } });
});
