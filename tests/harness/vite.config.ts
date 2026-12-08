/**
 * Coach harness (Workshop PR 2, e2e only): the REAL coach screens, styles and Dexie, built with the four network-facing
 * modules swapped for scripted fakes (plus a feature-flag override, so e2e can lay out the five-tab bar) (the same seams the unit tests mock). The production build and its transport,
 * prompts, Edge Functions and action resolvers are untouched; this bundle is never deployed.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import pkg from '../../package.json' with { type: 'json' };

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: here('.'),
  publicDir: here('../../public'),
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: [
      { find: /^virtual:pwa-register$/, replacement: here('./fakes/pwa-register.ts') },
      { find: /^@\/state\/app$/, replacement: here('./fakes/app.ts') },
      { find: /^@\/backend\/ai$/, replacement: here('./fakes/ai.ts') },
      { find: /^@\/backend\/coaching$/, replacement: here('./fakes/coaching.ts') },
      { find: /^@\/sync\/engine$/, replacement: here('./fakes/sync.ts') },
      { find: /^@\/config\/featureFlags$/, replacement: here('./fakes/featureFlags.ts') },
      { find: /^@\//, replacement: here('../../src/') },
    ],
  },
  plugins: [react(), tailwindcss()],
  build: { outDir: here('../../dist-harness'), emptyOutDir: true },
});
