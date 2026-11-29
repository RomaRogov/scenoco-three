#!/usr/bin/env node
/**
 * The packages as npm will hand them out, installed where nothing of this workspace can reach.
 *
 * Every test in this repository imports the sources, and every agent run resolved the packages
 * through a symlink into the workspace — so neither has ever seen what a user gets. That gap has
 * shipped a broken release before: `core@0.5.0` went out with a `sideEffects` list that let a
 * bundler drop half of it, and nothing here noticed, because no bundler ever met the package.
 *
 * So: `npm pack` every package and, in the system temp directory, walk the path a user walks —
 *
 *   1. `npm create @scenoco-three`, from the packed starter: install, check, build, and the built
 *      page run in Chrome;
 *   2. a copy of the breakout example on the packed packages: install, `npm run check` (tsc, and
 *      `scenoco check`: a scene only declares), build, and the built page playing a round;
 *   3. the bridge: `window.__scenoco` driving the game on its dev server, through page.evaluate.
 *
 * Along the way: every `@scenoco-three` package is installed once, from its tarball, and the
 * `@scenoco/kernel` under them once, from the registry at core's version — a second copy of the
 * kernel means two `Behaviour` classes and a silently broken `instanceof`.
 *
 *   node scripts/pack-smoke.mjs [--keep]
 *
 * Needs the packages built (`npm run build`) and Google Chrome installed. `--keep` leaves the
 * project behind and prints where it is.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const keep = process.argv.includes('--keep');
const work = mkdtempSync(join(tmpdir(), 'scenoco-pack-'));
const tarballs = join(work, 'tarballs');
const app = join(work, 'app');
mkdirSync(tarballs);

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (command, args, cwd, quiet = true) =>
  execFileSync(command, args, { cwd, encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
const step = (what) => console.log(`\n▸ ${what}`);
const fail = (message) => {
  throw new Error(message);
};

try {
  // --- 1. pack ------------------------------------------------------------------------------
  step('packing every published package');
  const packed = new Map(); // name → absolute tarball path
  for (const dir of readdirSync(join(repo, 'packages'))) {
    const root = join(repo, 'packages', dir);
    if (!existsSync(join(root, 'package.json'))) continue;
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (manifest.private) continue;
    const [info] = JSON.parse(run(npm, ['pack', '--json', '--pack-destination', tarballs], root));
    // A cache or an install left in a package folder ships with it: create@0.7.0 carried 5 MB of Vite's.
    const stray = info.files.find((f) => f.path.includes('node_modules/'));
    if (stray) fail(`${manifest.name} would publish ${stray.path} — exclude it in "files"`);
    // The rules card, for an agent in a project the starter did not make: written by core's prepack.
    if (dir === 'core' && !info.files.some((f) => f.path === 'AGENTS.md')) fail('core would publish no AGENTS.md — its prepack writes it');
    packed.set(manifest.name, join(tarballs, info.filename));
    console.log(`  ${manifest.name}@${manifest.version}  ${info.files.length} files`);
  }
  // Before the shared packages at the version core pins are published, the kernel repository's own
  // stand in for the registry — @scenoco/kernel, tools and editor, packed from it:
  // SCENOCO_SHARED=../scenoco-kernel npm run smoke:pack
  if (process.env.SCENOCO_SHARED) {
    const shared = resolve(process.env.SCENOCO_SHARED, 'packages');
    for (const dir of readdirSync(shared)) {
      if (!existsSync(join(shared, dir, 'package.json'))) continue;
      // Built already (`npm run build` there): a prepack's build output would land in the JSON.
      const [info] = JSON.parse(run(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', tarballs], join(shared, dir)));
      packed.set(info.name, join(tarballs, info.filename));
      console.log(`  ${info.name}@${info.version}  from ${shared}, not the registry`);
    }
  }
  const tarball = (name) => packed.get(name) ?? fail(`${name} was not packed`);
  /**
   * Every `@scenoco-three` dependency points at its tarball, and so — through `overrides` — does
   * every one a package has of its own (tools needs @scenoco/tools), or npm fetches that one from the
   * registry: the version being released, which is not there yet.
   */
  const onTarballs = (manifest) => {
    for (const deps of [manifest.dependencies, manifest.devDependencies]) {
      for (const name of Object.keys(deps ?? {})) if (packed.has(name)) deps[name] = `file:${tarball(name)}`;
    }
    manifest.overrides = Object.fromEntries([...packed.keys()].map((name) => [name, `file:${tarball(name)}`]));
  };

  // --- 2. the starter, as `npm create` makes it -----------------------------------------------
  step('npm create @scenoco-three, from the packed starter');
  const bootstrap = join(work, 'bootstrap');
  mkdirSync(bootstrap);
  writeFileSync(join(bootstrap, 'package.json'), JSON.stringify({ name: 'bootstrap', private: true }));
  run(npm, ['install', '--no-audit', '--no-fund', '--loglevel=error', tarball('@scenoco-three/create')], bootstrap);
  const starter = join(work, 'starter');
  run(process.execPath, [join(bootstrap, 'node_modules', '@scenoco-three', 'create', 'index.js'), starter], work);
  const starterManifest = JSON.parse(readFileSync(join(starter, 'package.json'), 'utf8'));
  onTarballs(starterManifest);
  writeFileSync(join(starter, 'package.json'), `${JSON.stringify(starterManifest, null, 2)}\n`);
  run(npm, ['install', '--no-audit', '--no-fund', '--loglevel=error'], starter, false);
  run(npm, ['run', 'check'], starter, false);
  run(npm, ['run', 'build'], starter, false);
  await runBuiltPage(join(starter, 'dist'), async (page) => {
    await page.waitForFunction(() => (document.querySelector('canvas')?.width ?? 0) > 0, undefined, { timeout: 30_000 });
    await page.keyboard.press('Space');
    await new Promise((done) => setTimeout(done, 500));
    console.log('  the starter runs, and drops a crate without an error');
  });

  // --- 3. a game, as a user has one ----------------------------------------------------------
  step('breakout, copied out of the workspace, on the packed packages');
  const example = join(repo, 'examples', 'breakout');
  mkdirSync(app);
  // public/ too: the UI's images, which its CSS names by address.
  for (const entry of ['src', 'public', 'index.html', 'vite.config.ts']) cpSync(join(example, entry), join(app, entry), { recursive: true });
  // Standalone: the example's own tsconfig extends the workspace's.
  writeFileSync(
    join(app, 'tsconfig.json'),
    `${JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true, noImplicitOverride: true,
          skipLibCheck: true, noEmit: true, lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: ['vite/client'],
          jsx: 'react-jsx', jsxImportSource: '@scenoco-three/core',
        },
        include: ['src'],
      },
      null,
      2,
    )}\n`,
  );
  const exampleManifest = JSON.parse(readFileSync(join(example, 'package.json'), 'utf8'));
  const workspace = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));
  const appManifest = {
    name: 'packed-breakout',
    private: true,
    type: 'module',
    scripts: exampleManifest.scripts,
    dependencies: { ...exampleManifest.dependencies, three: workspace.devDependencies.three },
    devDependencies: {
      ...exampleManifest.devDependencies,
      '@types/three': workspace.devDependencies['@types/three'],
      typescript: workspace.devDependencies.typescript,
      vite: workspace.devDependencies.vite,
    },
  };
  // Every `@scenoco-three` package from its tarball; nothing else changes, so npm resolves the
  // rest — three, vite, typescript — the way it will for a user.
  onTarballs(appManifest);
  writeFileSync(join(app, 'package.json'), `${JSON.stringify(appManifest, null, 2)}\n`);

  step('npm install, then npm run check');
  run(npm, ['install', '--no-audit', '--no-fund', '--loglevel=error'], app, false);
  run(npm, ['run', 'check'], app, false);

  // --- 4. one copy of each, from its tarball ---------------------------------------------------
  step('every @scenoco-three package installed once, from its tarball; the kernel once, at core\'s version');
  const lock = JSON.parse(readFileSync(join(app, 'package-lock.json'), 'utf8'));
  const kernelVersion = JSON.parse(readFileSync(join(repo, 'packages/core/package.json'), 'utf8')).dependencies['@scenoco/kernel'];
  const copies = new Map();
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    const match = /node_modules\/(@scenoco(?:-three)?\/[^/]+)$/.exec(path);
    if (!match) continue;
    copies.set(match[1], [...(copies.get(match[1]) ?? []), { path, resolved: entry.resolved ?? '', version: entry.version }]);
  }
  if (!copies.has('@scenoco/kernel')) fail('@scenoco/kernel is not installed: core depends on it');
  for (const [name, found] of copies) {
    if (found.length > 1) fail(`${name} is installed ${found.length} times: ${found.map((f) => f.path).join(', ')}`);
    // The shared packages are published from their own repository: from the registry, at the version
    // core pins — or from its tarballs, given SCENOCO_SHARED.
    const fromTarball = found[0].resolved.startsWith('file:');
    const shared = name.startsWith('@scenoco/');
    if (shared ? fromTarball !== !!process.env.SCENOCO_SHARED : !fromTarball) fail(`${name} came from ${found[0].resolved}`);
    if (name === '@scenoco/kernel' && found[0].version !== kernelVersion) fail(`@scenoco/kernel ${found[0].version} installed; core depends on ${kernelVersion}`);
    console.log(`  ${name}  once, ${found[0].resolved.replace(/^.*\//, '')}`);
  }

  // --- 5. the production build, run --------------------------------------------------------------
  step('npm run build, and the built page in Chrome');
  run(npm, ['run', 'build'], app, false);
  // What a release must not carry: development-only code, each found by a string only it has. The
  // bridge and the editor; the kernel's hook check; and three.js whole — what a port's ungated
  // `bridgeScope: { THREE }` keeps, seen by a class this game never uses.
  const built = readdirSync(join(app, 'dist', 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(app, 'dist', 'assets', f), 'utf8')).join('\n');
  for (const [what, text] of [['the bridge', '__scenoco'], ["the editor's page", 'scenoco-editor'], ['the hook check', 'camelCase here'], ['all of three.js', 'PMREMGenerator']]) {
    if (built.includes(text)) fail(`the production build carries ${what} (it has "${text}")`);
  }
  console.log('  no development code in it: no bridge, editor or hook check, and only the three.js it uses');
  await runBuiltPage(join(app, 'dist'), async (page) => {
    await page.waitForFunction(() => document.getElementById('level')?.textContent?.includes('NEON GRID'), undefined, { timeout: 30_000 });
    console.log('  the game runs: the first level is loaded and the HUD reports it');
    // A real round: past the splash, launch, and wait for the ball to break a brick against the wall.
    await page.keyboard.press('Space');
    await new Promise((done) => setTimeout(done, 300));
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('score')?.textContent !== '00000', undefined, { timeout: 30_000 });
    console.log('  a launched ball breaks a brick, and the score shows it');
  });

  // --- 6. the bridge, as a test or an agent's browser tool uses it -----------------------------------
  step('window.__scenoco on the dev server');
  await runBridge(app);

  console.log(`\n✓ packed install works end to end${keep ? `\n  project kept at ${app}` : ''}`);
} catch (error) {
  console.error(`\n✗ ${error instanceof Error ? error.message : String(error)}`);
  if (error?.stdout) console.error(String(error.stdout).slice(-4000));
  if (error?.stderr) console.error(String(error.stderr).slice(-4000));
  console.error(`  project left at ${app}`);
  process.exitCode = 1;
} finally {
  if (keep || process.exitCode) {
    // Kept for a look; the system cleans its temp directory.
  } else {
    rmSync(work, { recursive: true, force: true });
  }
}

/** Chrome on the GPU, from this workspace's driver: it is the thing doing the looking, not the thing under test. */
async function launchChrome() {
  const { chromium } = await import(join(repo, 'node_modules', 'playwright-core', 'index.mjs'));
  return chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader'])],
  });
}

/** Serve `dist`, open it in Chrome, run `play` on the page, and hear every error. */
async function runBuiltPage(dist, play) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
  const server = createServer((req, res) => {
    const path = join(dist, decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
    const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'index.html') : path;
    if (!file.startsWith(dist) || !existsSync(file)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
    res.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, done));
  const url = `http://localhost:${server.address().port}/`;

  const browser = await launchChrome();
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    page.on('pageerror', (error) => errors.push(String(error)));
    // A console "404" names no URL, so failed requests are read off the network instead. The
    // favicon is the browser asking on its own; a starter that ships none is not broken.
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text());
    });
    page.on('response', (response) => {
      if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
        errors.push(`${response.status()} ${response.url()}`);
      }
    });
    await page.goto(url);
    await play(page);
  } catch (error) {
    fail(`the built page did not run: ${error instanceof Error ? error.message : error}${errors.length ? `\n  ${errors.join('\n  ')}` : ''}`);
  } finally {
    await browser.close();
    server.close();
  }
  if (errors.length) fail(`the built page reported errors:\n  ${errors.join('\n  ')}`);
}

/** The packed app's own dev server, and the bridge core installs there, driven through page.evaluate. */
async function runBridge(root) {
  const port = 5170 + Math.floor(Math.random() * 20);
  // Its own process group, so stopping it stops Vite too, not only npm.
  const dev = spawn(npm, ['run', 'dev', '--', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore', detached: true, shell: process.platform === 'win32' });
  const url = `http://localhost:${port}/`;
  const browser = await launchChrome();
  try {
    for (let tries = 0; ; tries++) {
      if (await fetch(url).then((r) => r.ok, () => false)) break;
      if (tries > 150) fail(`the dev server did not answer at ${url}`);
      await new Promise((done) => setTimeout(done, 200));
    }
    const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
    await page.goto(url);
    await page.waitForFunction(() => window.__scenoco, undefined, { timeout: 30_000 });
    await page.evaluate(() => window.__scenoco.ready());
    const outline = await page.evaluate(() => window.__scenoco.outline(4));
    for (const expected of ['Progress', 'GameState', 'Ball', 'Rigidbody2D']) {
      if (!outline.includes(expected)) fail(`the bridge's outline has no ${expected}:\n${outline}`);
    }
    console.log('  outlines the running game');
    const launched = await page.evaluate(async () => {
      await window.__scenoco.press('Space'); // past the splash
      await window.__scenoco.press('Space'); // the launch
      return window.__scenoco.until("GameState.phase === 'playing'", 60);
    });
    if (!launched.met) fail('Space did not launch the ball through the bridge');
    console.log('  presses a key and steps the held clock to the launch');
  } finally {
    await browser.close();
    try {
      process.kill(-dev.pid);
    } catch {
      dev.kill();
    }
  }
}
