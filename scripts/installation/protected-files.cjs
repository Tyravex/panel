const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
function noLinks(file) {
  const resolved = path.resolve(file);
  for (let current = resolved; current !== path.dirname(current); current = path.dirname(current)) {
    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) throw new Error('Links are not accepted in recovery paths');
  }
  return resolved;
}
function privateEnvironment(file, allowed) {
  const target = noLinks(file), stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.size > 65536 || (process.platform !== 'win32' && (stat.mode & 0o077))) throw new Error('Operator key file must be a private regular file');
  const result = {};
  for (const line of fs.readFileSync(target, 'utf8').split(/\r?\n/)) {
    const match = /^(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line.trim());
    if (!match || !allowed.includes(match[1])) continue;
    if (match[1] in result) throw new Error('Duplicate protected configuration field');
    let value = match[2];
    if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) value = value.slice(1, -1);
    if (/[\r\n\0']/.test(value)) throw new Error('Invalid protected configuration field');
    result[match[1]] = value;
  }
  return result;
}
const rawHash = file => createHash('sha256').update(fs.readFileSync(noLinks(file))).digest('hex');
async function hashBackup(file) {
  const target = noLinks(file), stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.size < 38 || stat.size > 2 * 1024 ** 3) throw new Error('Invalid or oversized encrypted panel backup');
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(target, { flags: fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) })) hash.update(chunk);
  return hash.digest('hex');
}
module.exports = { noLinks, privateEnvironment, rawHash, hashBackup };
