/**
 * Package the built `crazygames` target into a submission zip for the portal.
 * Includes ONLY the portal-relevant files — the game and its assets — and omits
 * the own-site content pages, ads.txt, robots.txt, og-image and site.css.
 *
 * Run after `npm run build:crazygames` (the `package:crazygames` script does both).
 */
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const stage = resolve(root, '.cg-stage');
const out = resolve(root, 'cup-shuffle-crazygames.zip');

if (!existsSync(dist)) {
  console.error('dist/ not found — run `npm run build:crazygames` first.');
  process.exit(1);
}

rmSync(stage, { recursive: true, force: true });
rmSync(out, { force: true });
mkdirSync(stage, { recursive: true });

// Portal bundle: the game only.
const include = ['index.html', 'favicon.svg', 'assets'];
for (const name of include) {
  const src = resolve(dist, name);
  if (existsSync(src)) cpSync(src, resolve(stage, name), { recursive: true });
}

// Portal policy: no links that navigate out of the game. The game also removes
// these at runtime, but strip them from the shipped HTML entirely to be safe.
const indexPath = resolve(stage, 'index.html');
if (existsSync(indexPath)) {
  const html = readFileSync(indexPath, 'utf8').replace(
    /\s*<nav class="legal-links"[\s\S]*?<\/nav>/,
    '',
  );
  writeFileSync(indexPath, html);
}

function makeZip() {
  try {
    execSync(`cd ${JSON.stringify(stage)} && zip -r -q ${JSON.stringify(out)} .`, { stdio: 'pipe' });
    return 'zip';
  } catch {
    /* fall back */
  }
  try {
    const base = JSON.stringify(out.replace(/\.zip$/, ''));
    execFileSync(
      'python3',
      ['-c', `import shutil; shutil.make_archive(${base}, 'zip', ${JSON.stringify(stage)})`],
      { stdio: 'pipe' },
    );
    return 'python3';
  } catch {
    /* no tool */
  }
  return null;
}

const tool = makeZip();
rmSync(stage, { recursive: true, force: true });

if (!tool || !existsSync(out)) {
  console.error('Could not create the zip (need either `zip` or `python3`).');
  process.exit(1);
}

console.log(`Created cup-shuffle-crazygames.zip via ${tool} — ${(statSync(out).size / 1024).toFixed(0)} KiB`);
