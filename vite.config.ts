import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Served from GitHub Pages under /pin-ball/; the path comes from `homepage` in package.json.
const { homepage } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { homepage: string };

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? `${new URL(homepage).pathname.replace(/\/$/, '')}/` : '/',
  // Only this checkout's tests: agent worktrees under .claude/worktrees hold their own copies.
  test: { include: ['src/**/*.test.ts'] },
}));
