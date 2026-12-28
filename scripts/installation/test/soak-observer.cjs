const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const MAX_SECONDS = 48 * 60 * 60;
function soakDuration(raw) {
  if (raw === undefined) return 0;
  if (!/^[1-9]\d*$/.test(raw) || Number(raw) < 60 || Number(raw) > MAX_SECONDS)
    throw new Error('Soak duration must be between 60 and 172800 seconds');
  return Number(raw);
}

/** Observes only the caller's isolated fixture. It never mutates or repairs the deployment. */
async function observeDeployment({ seconds, sample, record, shouldStop = () => false, now = () => performance.now(), pause = ms => new Promise(resolve => setTimeout(resolve, ms)), intervalMs = 60000 }) {
  if (!Number.isSafeInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS || intervalMs < 1)
    throw new Error('Invalid bounded observation interval');
  const started = now();
  const report = {
    scope: 'isolated_panel_postgresql_redis_no_agent_workload',
    startedAt: new Date().toISOString(), requestedSeconds: seconds,
    elapsedSeconds: 0, samples: 0, failures: 0, consecutiveFailures: 0,
    state: 'RUNNING', build: null, memoryFirst: null, memoryLast: null, memoryPeak: {},
  };
  try {
    do {
      if (shouldStop()) throw new Error('Isolated observation cancelled');
      try {
        const value = await sample();
        if (!value || value.healthy !== true || !value.build || !Array.isArray(value.containers) || value.containers.length !== 4)
          throw new Error('Invalid or unhealthy observation');
        const build = { version: value.build.version, commit: value.build.commit };
        if (typeof build.version !== 'string' || typeof build.commit !== 'string' ||
            (report.build && JSON.stringify(report.build) !== JSON.stringify(build)))
          throw new Error('Build identity changed during observation');
        report.build ??= build;
        const memory = {};
        for (const container of value.containers) {
          if (!['backend', 'frontend', 'postgres', 'redis'].includes(container.service) ||
              container.running !== true || container.restarts !== 0 ||
              !Number.isSafeInteger(container.memoryBytes) || container.memoryBytes < 0 || container.service in memory)
            throw new Error('Container observation failed');
          memory[container.service] = container.memoryBytes;
          report.memoryPeak[container.service] = Math.max(report.memoryPeak[container.service] ?? 0, container.memoryBytes);
        }
        report.memoryFirst ??= memory;
        report.memoryLast = memory;
        report.consecutiveFailures = 0;
      } catch {
        // Provider errors can contain credentials. Persist only bounded counters and a fixed state.
        report.failures++;
        report.consecutiveFailures++;
      }
      report.samples++;
      report.elapsedSeconds = Math.max(0, (now() - started) / 1000);
      await record({ ...report, checkedAt: new Date().toISOString() });
      if (report.consecutiveFailures >= 3) throw new Error('Three consecutive isolated observation failures');
      if (report.elapsedSeconds >= seconds) break;
      await pause(Math.min(intervalMs, (seconds - report.elapsedSeconds) * 1000));
    } while (true);
    report.state = report.failures ? 'FAILED' : 'COMPLETED';
    await record({ ...report, finishedAt: new Date().toISOString() });
    if (report.failures) throw new Error('Isolated observation recorded failures');
    return report;
  } catch (error) {
    report.state = shouldStop() ? 'CANCELLED' : 'FAILED';
    await record({ ...report, finishedAt: new Date().toISOString() });
    throw error;
  }
}

function reportWriter(directory) {
  const base = path.resolve(directory);
  if (fs.existsSync(base)) throw new Error('Observation report directory already exists');
  fs.mkdirSync(base, { mode: 0o700 });
  return value => {
    fs.appendFileSync(path.join(base, 'samples.jsonl'), JSON.stringify(value) + '\n', { mode: 0o600 });
    const temporary = path.join(base, 'status.next.json');
    fs.writeFileSync(temporary, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(temporary, path.join(base, 'status.json'));
  };
}

module.exports = { soakDuration, observeDeployment, reportWriter };
