const fs = require('node:fs');
const path = require('node:path');
const { createHmac, timingSafeEqual, randomBytes } = require('node:crypto');
const file = directory => path.join(directory, '.native-control.json');
const proof = (token, instanceId, challenge) => createHmac('sha256', token).update(`${instanceId}:${challenge}`).digest('hex');
function equal(left, right) { if (typeof left !== 'string' || typeof right !== 'string') return false; const a = Buffer.from(left), b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); }
function read(directory) {
  const target = file(directory);
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4096 || (process.platform !== 'win32' && (stat.mode & 0o077))) throw new Error('NATIVE_CONTROL_INVALID');
  const record = JSON.parse(fs.readFileSync(target, 'utf8'));
  const config = JSON.parse(fs.readFileSync(path.join(directory, 'native.json'), 'utf8'));
  if (record.version !== 1 || record.deploymentId !== config.deploymentId || !/^[a-f0-9-]{36}$/.test(record.instanceId || '') || !/^[a-f0-9]{64}$/.test(record.token || '') || !Number.isInteger(record.port) || record.port < 1 || record.port > 65535) throw new Error('NATIVE_CONTROL_INVALID');
  return record;
}
async function identity(record, request = fetch) {
  const challenge = randomBytes(24).toString('hex');
  const response = await request(`http://127.0.0.1:${record.port}/identity?challenge=${challenge}`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
  const data = await response.json();
  if (!response.ok || data.instanceId !== record.instanceId || !equal(data.proof, proof(record.token, record.instanceId, challenge))) throw new Error('NATIVE_CONTROL_NOT_AUTHENTICATED');
  return data;
}
module.exports = { file, proof, equal, read, identity };
