// Hands a build that people on the test channel have tried to everybody, and keeps the one before it to go back to.
//   node .github/release.mjs <build number>          DRY=1 only says what it would do
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EVERYBODY = 'jini-autonomous-latest';
const BEFORE = 'jini-back-latest';

export function gh(...args) {
  return execFileSync(process.env.GH_BIN ?? 'gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
const number = (v) => Number(String(v).split('.').at(-1));

export function release(build, run = gh, dry = false) {
  if (!/^\d+$/.test(String(build))) throw new Error('Say which build, for example release-171');
  const dir = mkdtempSync(join(tmpdir(), 'release-'));
  const get = (tag, to) => {
    mkdirSync(to, { recursive: true });
    run('release', 'download', tag, '--dir', to, '--pattern', 'latest.json', '--pattern', 'Jini-Setup.exe', '--clobber');
    if (!existsSync(join(to, 'latest.json'))) throw new Error(`${tag} has no latest.json. It was made before test builds had one.`);
    const v = JSON.parse(readFileSync(join(to, 'latest.json'), 'utf8'));
    const p = v.platforms?.autonomous ?? v.platforms?.['windows-x86_64'];
    if (!v.version || !p?.signature || !p?.url) throw new Error(`${tag}: latest.json is not whole`);
    return v;
  };
  const next = get(`jini-test-build-${build}`, join(dir, 'next'));
  if (number(next.version) !== Number(build)) throw new Error(`That build calls itself ${next.version}`);
  const there = (tag) => { try { run('release', 'view', tag); return true; } catch { return false; } };
  // The first one here. There is nothing before it to go back to.
  if (!there(EVERYBODY)) {
    if (!dry) run('release', 'create', EVERYBODY, join(dir, 'next', 'latest.json'), join(dir, 'next', 'Jini-Setup.exe'), '--title', 'Jini', '--notes', 'The version for everybody.');
    return `${dry ? 'Would give' : 'Gave'} ${next.version} to everybody. It is the first one here.`;
  }
  const now = get(EVERYBODY, join(dir, 'now'));
  if (number(now.version) === Number(build)) throw new Error(`Everybody already has ${next.version}`);
  const put = (tag, from) => !dry && run('release', 'upload', tag, join(from, 'latest.json'), join(from, 'Jini-Setup.exe'), '--clobber');
  if (number(next.version) < number(now.version)) throw new Error(`Everybody has ${now.version}, which is newer. Apps never go back by themselves: build the older code again, and release that.`);
  // The way back first. If the rest fails, nobody has lost anything.
  // Across a change of format the older one could not read what the newer one wrote.
  const wayBack = (now.format ?? 1) === (next.format ?? 1);
  // Builds from before there were channels list only the system. It is the same file.
  now.platforms.back ??= now.platforms['windows-x86_64'];
  writeFileSync(join(dir, 'now', 'latest.json'), JSON.stringify(now));
  if (wayBack) {
    try {
      run('release', 'view', BEFORE);
    } catch {
      if (!dry) run('release', 'create', BEFORE, '--prerelease', '--title', 'The version before', '--notes', 'Jini looks here when somebody goes back to the version before.');
    }
    put(BEFORE, join(dir, 'now'));
  }
  put(EVERYBODY, join(dir, 'next'));
  return `${dry ? 'Would give' : 'Gave'} ${next.version} to everybody. Before it was ${now.version}${wayBack ? ', and the app can go back to it' : ', which the app cannot go back to: it could not read what this one writes'}.`;
}

if (process.argv[1]?.endsWith('release.mjs')) console.log(release(process.argv[2], gh, process.env.DRY === '1'));
