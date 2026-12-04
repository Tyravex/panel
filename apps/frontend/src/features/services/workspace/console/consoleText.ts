/* eslint-disable no-control-regex -- Intentionally remove terminal control characters from untrusted output. */
// Render output as text and discard terminal control sequences, never as HTML.
export function consolePlainText(value: string): string {
  return value
    .slice(0, 16384)
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, "")
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
}
