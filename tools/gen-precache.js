// Writes precache.js: every shipped static file, as ./relative paths. Run after any asset/source change.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skip = /(^|\/)(tests|tools|node_modules|\.git)(\/|$)|precache\.js$|package\.json$|\.md$|\/preview/;
const out = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f), rel = relative(root, p).split('\\').join('/');
    if (skip.test(rel)) continue;
    statSync(p).isDirectory() ? walk(p) : out.push('./' + rel);
  }
})(root);
out.sort();
writeFileSync(join(root, 'precache.js'), `self.PRECACHE = ${JSON.stringify(['./', ...out], null, 0)};\n`);
console.log('precache entries:', out.length);
