/**
 * The scenoco-game plugin, copied into a folder of its own: `node scripts/skill-mirror.mjs ../scenoco-game`.
 *
 * This repository's root is the plugin — `.claude-plugin/`, `.antigravity-plugin/`, `skills/` and `assets/logo.png` — and
 * installs as one, but some services won't take a repository this large. The copy holds only the
 * plugin, with `.antigravity-plugin/README.md` as its README. Everything in the target except `.git`
 * is replaced. It refuses while the manifests' version differs from core's, since the skill is
 * written for that release.
 */
import { cpSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT } from './discovery.mjs';

const target = process.argv[2] && resolve(process.argv[2]);
if (!target) {
  console.error('usage: node scripts/skill-mirror.mjs <folder>');
  process.exit(1);
}

const version = (path) => JSON.parse(readFileSync(join(ROOT, path), 'utf8')).version;
const core = version('packages/core/package.json');
const stale = ['.claude-plugin/plugin.json', '.antigravity-plugin/plugin.json'].filter((path) => version(path) !== core);
if (stale.length) {
  console.error(`core is ${core}; set "version" to it in ${stale.join(' and ')} first.`);
  process.exit(1);
}

for (const entry of readdirSync(target)) if (entry !== '.git') rmSync(join(target, entry), { recursive: true, force: true });
const copy = (from, to = from) => cpSync(join(ROOT, from), join(target, to), { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });
copy('.claude-plugin');
copy('.antigravity-plugin');
copy('skills');
copy('assets/logo.png');
copy('.antigravity-plugin/README.md', 'README.md');
copy('LICENSE');
console.error(`scenoco-game ${core} copied to ${target}.`);
