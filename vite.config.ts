/// <reference types="vitest" />
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// base './' so the build works from any path: the Capacitor webview, GitHub Pages, file://
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },   // shown in the menu
  build: { target: ['es2020', 'safari14'], assetsInlineLimit: 0 },
  test: { environment: 'node' },
});
