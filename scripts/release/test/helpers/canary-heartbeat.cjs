// Rename within the same volume so readers see a complete old or new timestamp.
// Truncating the live heartbeat can otherwise produce false failed observations.
const CANARY_COMMAND =
  "set -eu; echo preserved >/data/marker; while :; do date +%s >/data/heartbeat.next; mv -f /data/heartbeat.next /data/heartbeat; sleep 1; done";

module.exports = { CANARY_COMMAND };
