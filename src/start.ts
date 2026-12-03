import { createStart } from "@tanstack/react-start";

// Pages render in the browser; loaders call server functions directly (no login, no token).
export const startInstance = createStart(() => ({
  defaultSsr: false,
}));
