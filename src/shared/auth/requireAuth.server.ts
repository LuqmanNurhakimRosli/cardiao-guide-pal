/**
 * Session verification shared by server functions and API routes (spec S-01 / S-03).
 * The clinician ID used for audit entries always comes from the verified token,
 * never from client input.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface SessionUser {
  userId: string;
  email: string | null;
  role: string | null;
}

export interface Session {
  user: SessionUser;
  /** Supabase client acting as this clinician: RLS sees auth.uid() = user.userId. */
  db: SupabaseClient<Database>;
}

/** Returns the verified session for a `Bearer <jwt>` header, or null. */
export async function verifyBearer(authHeader: string | null): Promise<Session | null> {
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token.split(".").length !== 3) return null;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    console.error("[auth] SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY not set; rejecting request");
    return null;
  }

  const db = createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims?.sub) return null;

  // A valid Supabase account is not enough: only accounts the project team has given a
  // clinician role (app_metadata, writable only with the service role / dashboard) get in.
  const appMeta = (claims.app_metadata ?? {}) as { role?: unknown };
  const assigned = typeof appMeta.role === "string" ? appMeta.role : null;
  // Open-access mode: anonymous guest sessions are allowed (see src/shared/auth/openAccess.ts).
  // Guests need BOTH the deploy flag and the database switch (public.is_clinician() checks
  // cdss_settings.open_access), so open_access_off.sql stops them everywhere at once.
  const guest =
    claims.is_anonymous === true &&
    process.env.OPEN_ACCESS === "true" &&
    (await db.rpc("is_clinician")).data === true;
  const role = guest ? "guest" : assigned;
  if (!role || (!guest && !CLINICAL_ROLES.has(role))) return null;

  return {
    user: {
      userId: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
      role,
    },
    db,
  };
}

/** Roles allowed to use the CDSS. Mirrors public.is_clinician() in the database. */
export const CLINICAL_ROLES = new Set(["clinician", "admin"]);
