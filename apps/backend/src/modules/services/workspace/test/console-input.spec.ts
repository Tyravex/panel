import {
  validateWorkspaceRequest,
  isWorkspaceRead,
} from '../workspace-contract';
describe('Application console input boundary', () => {
  it('accepts one bounded application command while keeping it a mutation', () => {
    expect(() =>
      validateWorkspaceRequest('runtime.input', {
        command: 'say Hello players',
      }),
    ).not.toThrow();
    expect(isWorkspaceRead('runtime.input')).toBe(false);
    expect(isWorkspaceRead('runtime.console')).toBe(true);
  });
  it.each([
    '',
    '   ',
    'say first\nsay second',
    'say test\rstop',
    'say\x00test',
    'a'.repeat(1025),
    'ą'.repeat(513),
  ])('rejects invalid input without dispatching', (command) => {
    expect(() =>
      validateWorkspaceRequest('runtime.input', { command }),
    ).toThrow('CONSOLE_INVALID_COMMAND');
  });
  it('rejects extra shell-like arguments and parameters on capability reads', () => {
    expect(() =>
      validateWorkspaceRequest('runtime.input', {
        command: 'help',
        shell: true,
      }),
    ).toThrow();
    expect(() =>
      validateWorkspaceRequest('runtime.console', { path: '/' }),
    ).toThrow();
  });
});
