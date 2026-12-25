// Usage: node scripts/validate.mjs [path to map.json]
import { readFileSync } from 'node:fs';
import { validateMap } from '../js/validate.js';

const file = process.argv[2] ?? new URL('../data/map.json', import.meta.url);
let map, errors;
try {
  map = JSON.parse(readFileSync(file, 'utf8'));
  errors = validateMap(map);
} catch (e) {
  errors = [e.message];
}
if (errors.length) {
  console.error(errors.map(e => `- ${e}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`OK: ${map.nodes.length} nodes, ${map.edges.length} lines, ${map.groups.length} groups.`);
}
