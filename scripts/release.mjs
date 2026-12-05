#!/usr/bin/env node
/**
 * StatTracker release helper — keeps the version in sync and commits.
 *
 * Usage (from repo root or frontend/):
 *   node scripts/release.mjs "feat: add weekly games"   # feat → major bump (X+1).0
 *   node scripts/release.mjs "fix: waitlist ordering"   # anything else → minor bump X.(Y+1)
 *   node scripts/release.mjs --major "refactor!: ..."   # force major / --minor to force minor
 *   node scripts/release.mjs --dry-run "fix: ..."       # show what would happen
 *   node scripts/release.mjs check                      # verify the 3 version files agree
 *
 * A release bumps frontend/src/version.ts, frontend/package.json and README.md,
 * and commits them together with what you already staged (git add <files> first).
 * Unstaged work is left alone. Pass --all to stage every change instead.
 * It never pushes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = {
  version: resolve(ROOT, 'frontend/src/version.ts'),
  pkg: resolve(ROOT, 'frontend/package.json'),
  readme: resolve(ROOT, 'README.md'),
};

const read = (p) => readFileSync(p, 'utf8');

export function readVersions() {
  const v = read(FILES.version).match(/APP_VERSION\s*=\s*'(\d+)\.(\d+)'/);
  const p = JSON.parse(read(FILES.pkg)).version?.match(/^(\d+)\.(\d+)\.0$/);
  const r = read(FILES.readme).match(/version-v(\d+)\.(\d+)-/);
  const fmt = (m) => (m ? `${m[1]}.${m[2]}` : null);
  return { versionTs: fmt(v), packageJson: fmt(p), readme: fmt(r) };
}

export function bumpType(message, flags = {}) {
  if (flags.major) return 'major';
  if (flags.minor) return 'minor';
  // Conventional commits: feat / feat(scope) / any type with "!" = major feature
  return /^(feat(\(.+\))?|\w+(\(.+\))?!):/.test(message.trim()) ? 'major' : 'minor';
}

export function nextVersion(current, type) {
  const [x, y] = current.split('.').map(Number);
  return type === 'major' ? `${x + 1}.0` : `${x}.${y + 1}`;
}

function versionEdits(next) {
  const [x, y] = next.split('.');
  return [
    [FILES.version, (s) => s.replace(/APP_VERSION\s*=\s*'[\d.]+'/, `APP_VERSION = '${next}'`)],
    [FILES.pkg, (s) => s.replace(/"version":\s*"[\d.]+"/, `"version": "${x}.${y}.0"`)],
    [FILES.readme, (s) => s.replace(/version-v[\d.]+-/, `version-v${next}-`)],
  ];
}

function writeVersion(next) {
  for (const [file, edit] of versionEdits(next)) writeFileSync(file, edit(read(file)));
}

/**
 * Stage only the version change of each file: the staged copy gets the same
 * edit, so other unstaged edits in those files (say a draft README entry) stay out.
 */
function stageVersionOnly(next) {
  const git = (args, input) =>
    execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', ...(input !== undefined ? { input } : {}) });
  for (const [file, edit] of versionEdits(next)) {
    const rel = relative(ROOT, file).split(sep).join('/');
    const blob = git(['hash-object', '-w', '--stdin'], edit(git(['show', `:${rel}`]))).trim();
    git(['update-index', '--cacheinfo', `100644,${blob},${rel}`]);
  }
}

function check() {
  const v = readVersions();
  const values = Object.values(v);
  if (values.some((x) => !x) || new Set(values).size !== 1) {
    console.error('✗ Version files are out of sync:', v);
    process.exit(1);
  }
  const escaped = v.versionTs.replace('.', '\\.');
  if (!new RegExp(`^### v${escaped}\\s*$`, 'm').test(read(FILES.readme))) {
    console.error(`✗ README.md has no changelog entry for v${v.versionTs}. Add a "### v${v.versionTs}" section with a few bullet points.`);
    process.exit(1);
  }
  console.log(`✓ Version v${v.versionTs} is in sync across version.ts, package.json and README.md, with a changelog entry`);
}

function main(argv) {
  if (argv[0] === 'check') return check();

  const flags = {
    major: argv.includes('--major'),
    minor: argv.includes('--minor'),
    dryRun: argv.includes('--dry-run'),
    all: argv.includes('--all'),
  };
  const message = argv.filter((a) => !a.startsWith('--')).join(' ').trim();
  if (!message) {
    console.error('Usage: node scripts/release.mjs [--major|--minor] [--dry-run] [--all] "<commit message>"');
    process.exit(1);
  }

  const current = readVersions();
  if (new Set(Object.values(current)).size !== 1) {
    console.error('✗ Fix out-of-sync version files first:', current);
    process.exit(1);
  }

  const type = bumpType(message, flags);
  const next = nextVersion(current.versionTs, type);
  // Put the version in the commit subject, matching existing history ("fix: v5.4 ...")
  const subject = message.replace(/^([\w()!]+:\s*)(v\d+\.\d+\s+)?/, `$1v${next} `);

  const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!flags.all && !staged) {
    console.error('✗ Nothing staged. Stage the files for this release first (git add <files>), or pass --all.');
    process.exit(1);
  }

  console.log(`${type} bump: v${current.versionTs} → v${next}`);
  console.log(`commit: ${subject}`);
  console.log(
    flags.all
      ? 'staging: every change (--all)'
      : ['staging: version files + already staged:', ...staged.split('\n').map((f) => `  ${f}`)].join('\n')
  );
  if (flags.dryRun) return;

  writeVersion(next);
  if (flags.all) execFileSync('git', ['add', '-A'], { cwd: ROOT, stdio: 'inherit' });
  else stageVersionOnly(next);
  execFileSync('git', ['commit', '-m', subject], { cwd: ROOT, stdio: 'inherit' });
  console.log(`✓ Committed v${next}. Push when ready: git push origin main`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
