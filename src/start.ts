import { createStart } from "@tanstack/react-start";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

// The Supabase session lives in browser storage, so pages render on the client:
// loaders run in the browser and every server-function call carries the bearer token.
export const startInstance = createStart(() => ({
  defaultSsr: false,
  functionMiddleware: [attachSupabaseAuth],
}));
