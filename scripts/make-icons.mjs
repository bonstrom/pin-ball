// Renders scripts/icon.svg to the PNG icons the web manifest and iOS need (public/icons).
// Uses the same headless Chromium as scripts/perf.mjs. Run with `npm run icons`.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

function findChromium() {
  if (process.env.PERF_CHROMIUM) return process.env.PERF_CHROMIUM;
  const root = join(homedir(), '.cache', 'ms-playwright');
  const shells = existsSync(root) ? readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort() : [];
  for (const shell of shells.reverse()) {
    for (const sub of readdirSync(join(root, shell))) {
      const bin = join(root, shell, sub, 'chrome-headless-shell');
      if (existsSync(bin)) return bin;
    }
  }
  throw new Error(`No chrome-headless-shell in ${root}; set PERF_CHROMIUM to a Chromium binary.`);
}

const svg = readFileSync(new URL('./icon.svg', import.meta.url), 'utf8');
const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });

const sizes = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
  ['favicon-32.png', 32],
];

const browser = await chromium.launch({ executablePath: findChromium() });
try {
  for (const [name, size] of sizes) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<html><body style="margin:0"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}" style="display:block"></body></html>`,
    );
    await page.screenshot({ path: new URL(name, out).pathname, omitBackground: true });
    await page.close();
    console.log(`public/icons/${name}`);
  }
} finally {
  await browser.close();
}
