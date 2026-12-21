import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Feature loader. Every folder in src/features/ with an index.js exporting
 * `register(ctx)` (and optionally `order`) is mounted automatically.
 * That is what lets the project be built and committed day by day: each day
 * adds folders, and the server keeps booting at every commit.
 */
export async function loadFeatures(ctx) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const names = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'index.js')))
    .map((d) => d.name);

  const mods = [];
  for (const name of names) {
    const mod = await import(`./${name}/index.js`);
    if (typeof mod.register === 'function') mods.push({ name, order: mod.order ?? 100, register: mod.register });
  }
  mods.sort((a, b) => a.order - b.order);
  for (const m of mods) {
    await m.register(ctx);
    console.log(`[feature] ${m.name} ready`);
  }
}
