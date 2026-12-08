/// <reference types="vitest/config" />
import dns from "node:dns";

import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// Resolve "localhost" to 127.0.0.1 first, so the dev server answers on IPv4 as well as by name.
// (Otherwise Node binds it to the IPv6 address [::1] only, and browsers that try 127.0.0.1 can't connect.)
dns.setDefaultResultOrder("ipv4first");

const apiPort = Number(process.env.ACCOUNTABLE_API_PORT ?? 8000);
const webPort = Number(process.env.ACCOUNTABLE_WEB_PORT ?? 5173);

// Development needs inline scripts (React's refresh preamble) and the reload socket. The built app
// gets the strict policy: only its own scripts, styles, fonts and API, and no other host.
const common = [
  "default-src 'self'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];
const devPolicy = [...common, "script-src 'self' 'unsafe-inline'", `connect-src 'self' ws://localhost:${webPort}`].join(
  "; ",
);
const buildPolicy = [...common, "script-src 'self'", "connect-src 'self'"].join("; ");

const frameHeaders = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

// Puts the strict policy into the built index.html too, so it applies however the files are served.
function strictPolicyInBuild(): Plugin {
  return {
    name: "accountable-csp",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace(
        '<meta charset="utf-8" />',
        `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${buildPolicy.replace("; frame-ancestors 'none'", "")}" />`,
      ),
  };
}

export default defineConfig({
  plugins: [react(), strictPolicyInBuild()],
  server: {
    host: "localhost",
    port: webPort,
    strictPort: true,
    headers: { "Content-Security-Policy": devPolicy, ...frameHeaders },
    proxy: {
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
    },
  },
  preview: {
    host: "localhost",
    port: 4173,
    strictPort: true,
    headers: { "Content-Security-Policy": buildPolicy, ...frameHeaders },
    proxy: {
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // main.tsx only mounts the app; the test helpers aren't app code.
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/main.tsx", "src/**/*.d.ts"],
      reporter: ["text-summary", "text"],
      skipFull: true,
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
