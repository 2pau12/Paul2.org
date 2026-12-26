// Browsers keep what lies in vendor/, fonts/ and art/ for a week without asking again (nefima-sites.sh). So a file there may never change under the
// same address: whoever was here before would get the old one together with a new page. On December 25, 2026 the satellites didn't load for them, for
// five hours. Our own programs therefore lie in lib/, where browsers ask every time. A new picture in art/things needs a higher NEW in things.js, new
// far tiles in art/world a higher WORLD in tiles.mjs, everything else a new name.
// tongues.mjs and tv.mjs ask this, too: node lab/sky/tools/kept.mjs     It compares with the newest main that this computer knows.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const HERE = new URL('..', import.meta.url), git = (...a) => { try { return execFileSync('git', a, { cwd: HERE, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
const OURS = /^art\/share\/\d+\/kit\./; // no browser asks for these two, our server reads them from its own disk
const COUNTED = { 'art/things/': ['things.js', /const NEW = (\d+)/], 'art/world/': ['tiles.mjs', /\bWORLD = (\d+)/] };

export function kept(wrong) {
  const was = git('merge-base', 'HEAD', 'origin/main').trim(); if (!was) return;
  const changed = git('diff', '--name-only', '--no-renames', '--diff-filter=M', '--relative', was, '--', 'vendor', 'fonts', 'art').split('\n').filter((f) => f && !OURS.test(f)), told = new Set();
  for (const f of changed) {
    const k = Object.keys(COUNTED).find((x) => f.startsWith(x)); if (!k) { wrong(`${f} changed, but browsers keep it for a week: give it a new name`); continue; }
    const [file, number] = COUNTED[k], n = (s) => +(number.exec(s) || [0, 0])[1]; if (n(readFileSync(new URL(file, HERE), 'utf8')) > n(git('show', `${was}:./${file}`)) || told.has(k)) continue;
    told.add(k); wrong(`${f} changed, but browsers keep it for a week: raise the number in ${file}`);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { let bad = 0; kept((x) => { bad++; console.log(x); }); console.log(bad ? `${bad} to look at` : 'nothing changed under an old address'); process.exit(bad ? 1 : 0); }
