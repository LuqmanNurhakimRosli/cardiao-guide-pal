import { useState, type FormEvent } from "react";
import { Heart, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";

/** Only same-origin paths are accepted as a post-login destination (no open redirect). */
function safeRedirect(target?: string): string {
  if (!target) return "/patients";
  try {
    // Resolve like the browser does ("/\evil.com" → evil.com) and require the same origin.
    const url = new URL(target, window.location.origin);
    // Return the absolute, validated URL: a re-serialized path like "//evil.com" would leave the site.
    return url.origin === window.location.origin ? url.href : "/patients";
  } catch {
    return "/patients";
  }
}

export function LoginPage({ redirectTo }: { redirectTo?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (signInError) {
      setError("Sign-in failed. Check your email and password.");
      setSubmitting(false);
      return;
    }
    // Only accounts given a clinician role by the project team may use the CDSS.
    const role = (data.user?.app_metadata as { role?: string } | undefined)?.role;
    if (role !== "clinician" && role !== "admin") {
      await supabase.auth.signOut();
      setError("This account does not have clinician access. Ask the project team to enable it.");
      setSubmitting(false);
      return;
    }
    // Full navigation so every loader re-runs with the new session.
    window.location.assign(safeRedirect(redirectTo));
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600">
            <Heart className="size-5 fill-rose-500/20" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight">My HEART:AFCArE</h1>
            <p className="text-xs text-muted-foreground">Clinician sign-in</p>
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm"
          aria-describedby={error ? "login-error" : undefined}
        >
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-11"
            />
          </div>

          {error && (
            <p id="login-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button type="submit" className="h-11 w-full" disabled={submitting}>
            {submitting && <Loader2 className="mr-2 size-4 animate-spin" />}
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          Access is limited to registered clinicians. Accounts are issued by the project team.
        </p>
      </div>
    </div>
  );
}
