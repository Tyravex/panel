import { runLoad, type LoadConfig } from './load-generator';

/** Fixtures travel over stdin and never appear in command arguments or reports. */
async function main() {
  if (process.env.TYRAVEX_PERFORMANCE_TEST_ACTIVE !== '1')
    throw new Error('Use the isolated performance runner.');
  let input = '';
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 2000000)
      throw new Error('Load configuration is too large.');
  }
  const result = await runLoad(JSON.parse(input) as LoadConfig);
  process.stdout.write(JSON.stringify(result));
}
void main().catch(() => {
  console.error('Isolated HTTP load client failed.');
  process.exitCode = 1;
});
