const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

// The panel owns public metadata; the separately built agent embeds an exact copy.
const source = path.resolve(__dirname, '../../packages/types/src/services/games/steam/recipes');
const agent = path.resolve(process.argv[2] || path.join(__dirname, '../../../agent'));
const destination = path.join(agent, 'internal/games/steamgames/recipes');
const files = fs.readdirSync(source).filter(name => name.endsWith('.json')).sort();
const mirrored = fs.readdirSync(destination).filter(name => name.endsWith('.json')).sort();
assert.deepEqual(mirrored, files, 'Panel/agent Steam recipe inventory differs');
for (const name of files) {
  const expected = JSON.parse(fs.readFileSync(path.join(source, name), 'utf8'));
  const actual = JSON.parse(fs.readFileSync(path.join(destination, name), 'utf8'));
  assert.deepEqual(actual, expected, `Recipe drift: ${name}`);
}
console.log(`PASS: ${files.length} native Steam recipes match the agent`);
