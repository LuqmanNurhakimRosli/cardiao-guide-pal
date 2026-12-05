// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// ---- Build metadata (consumed by src/shared/version.ts) ----

/** App version comes from package.json so there is exactly one place to bump. */
function readAppVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : "dev";
  } catch {
    return "dev";
  }
}

/** Short commit sha; "unknown" when git is missing or the checkout has no metadata (CI shallow/zip builds). */
function readCommitSha(): string {
  try {
    return (
      execSync("git rev-parse --short HEAD", {
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 5000, // never let a hung git stall the build
        encoding: "utf8",
      }).trim() || "unknown"
    );
  } catch {
    return "unknown";
  }
}

export default defineConfig({
  vite: {
    define: {
      __APP_VERSION__: JSON.stringify(readAppVersion()),
      __BUILD_SHA__: JSON.stringify(readCommitSha()),
      __BUILD_DATE__: JSON.stringify(new Date().toISOString()),
    },
  },
});
