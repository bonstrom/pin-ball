import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Served from GitHub Pages under /pin-ball/; the path comes from `homepage` in package.json.
const { homepage } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { homepage: string };

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? `${new URL(homepage).pathname.replace(/\/$/, '')}/` : '/',
}));
