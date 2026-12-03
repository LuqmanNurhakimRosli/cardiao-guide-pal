/**
 * Database access for the server, with NO login (researcher decision, 2026-12-03).
 *
 * Every request uses one Supabase client with the public (publishable) key. The tables are
 * opened to that key by supabase/optional/no_login.sql. All actions are recorded under one
 * shared identity, so the audit log cannot say which clinician acted.
 *
 * This does not meet spec S-01/S-03 or HASA AC-19. Use only with fictional benchmark data.
 * To bring login back, restore src/shared/auth from git history (commit before this change)
 * and run supabase/optional/login_required_again.sql.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Fixed identity for every action while there is no login (the nil UUID). */
export const OPEN_ACCESS_USER_ID = "00000000-0000-0000-0000-000000000000";

export interface SessionUser {
  userId: string;
  email: string | null;
  role: string | null;
}

export interface Session {
  user: SessionUser;
  db: SupabaseClient<Database>;
}

let cached: SupabaseClient<Database> | undefined;

export function openSession(): Session {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY are not set on the server.");
  }
  cached ??= createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { user: { userId: OPEN_ACCESS_USER_ID, email: null, role: "open" }, db: cached };
}
