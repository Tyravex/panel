const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');

function createSession({ lifetimeMs = 4 * 60 * 60 * 1000 } = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tyravex-host-setup-'));
  fs.chmodSync(directory, 0o700);
  const token = randomBytes(32).toString('hex');
  const file = path.join(directory, 'setup-token');
  fs.writeFileSync(file, token + '\n', { flag: 'wx', mode: 0o600 });
  const digest = createHash('sha256').update(token).digest();
  const expiresAt = Date.now() + lifetimeMs;
  let failures = 0, resetAt = Date.now() + 60000;
  return {
    directory, file, token,
    authorize(value) {
      if (Date.now() > expiresAt) return 401;
      if (Date.now() >= resetAt) { failures = 0; resetAt = Date.now() + 60000; }
      if (failures >= 20) return 429;
      const valid = typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) && timingSafeEqual(createHash('sha256').update(value).digest(), digest);
      if (!valid) failures++;
      return valid ? 200 : 401;
    },
    dispose() {
      const resolved = fs.realpathSync(directory);
      if (path.dirname(resolved) !== fs.realpathSync(os.tmpdir()) || !path.basename(resolved).startsWith('tyravex-host-setup-')) throw new Error('UNSAFE_SESSION_CLEANUP');
      fs.rmSync(resolved, { recursive: true, force: true });
    },
  };
}
module.exports = { createSession };
