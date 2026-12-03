import {
  Outlet,
  Link,
  createRootRoute,
  HeadContent,
  Scripts,
  redirect,
} from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { OPEN_ACCESS } from "@/shared/auth/openAccess";

import appCss from "../styles.css?url";

const PUBLIC_PATHS = new Set(["/login"]);

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  // S-01: every page needs a session. Data is also guarded server-side by requireAuth;
  // this only sends signed-out users to the login page (runs in the browser, defaultSsr: false).
  beforeLoad: async ({ location }) => {
    if (typeof window === "undefined") return;
    if (OPEN_ACCESS) {
      // Open access: no login page; each visitor gets an anonymous guest session.
      if (location.pathname === "/login") throw redirect({ to: "/patients" });
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) {
          throw new Error(
            "Guest access is not enabled. In Supabase turn on Authentication → Sign In / Providers → Allow anonymous sign-ins.",
          );
        }
      }
      return;
    }
    if (PUBLIC_PATHS.has(location.pathname)) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "My HEART:AFCArE — CDSS for Atrial Fibrillation" },
      {
        name: "description",
        content:
          "Clinical Decision Support System for Atrial Fibrillation management integrated with EMR.",
      },
      { name: "author", content: "CDSS Demo" },
      { property: "og:title", content: "My HEART:AFCArE — CDSS for Atrial Fibrillation" },
      {
        property: "og:description",
        content:
          "Web app for Atrial Fibrillation management, simulating EMR integration for clinical decision support.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "My HEART:AFCArE — CDSS for Atrial Fibrillation" },
      {
        name: "description",
        content:
          "Web app for Atrial Fibrillation management, simulating EMR integration for clinical decision support.",
      },
      {
        name: "twitter:description",
        content:
          "Web app for Atrial Fibrillation management, simulating EMR integration for clinical decision support.",
      },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/66a2a192-af3a-47b6-bc10-d0f9c86f289a/id-preview-8751bbb7--bac7b008-5ec1-4e12-a6f8-1ee1f19f1ad9.lovable.app-1777797469070.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/66a2a192-af3a-47b6-bc10-d0f9c86f289a/id-preview-8751bbb7--bac7b008-5ec1-4e12-a6f8-1ee1f19f1ad9.lovable.app-1777797469070.png",
      },
    ],
    links: [
      {
        rel: "preconnect",
        href: "https://fonts.googleapis.com",
      },
      {
        rel: "preconnect",
        href: "https://fonts.gstatic.com",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return <Outlet />;
}
