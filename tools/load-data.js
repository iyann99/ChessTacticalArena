// Node-only helper: reads JSON from disk and initialises the core ruleset.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initRules } from '../src/core/rules.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../src/data');
export const readData = n => JSON.parse(readFileSync(join(dir, n), 'utf8'));
export function loadBundle() {
  return {
    units: readData('units.json'), abilities: readData('abilities.json'),
    statuses: readData('statuses.json'), config: readData('config.json'),
  };
}
export function boot() { return initRules(loadBundle()); }
