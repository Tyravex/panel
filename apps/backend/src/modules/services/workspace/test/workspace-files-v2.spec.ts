import {
  isWorkspaceRead,
  validateWorkspaceRequest,
} from '../workspace-contract';
describe('Runtime file operations contract', () => {
  it('distinguishes file reads from copies and archive mutations', () => {
    expect(isWorkspaceRead('files.readChunk')).toBe(true);
    expect(isWorkspaceRead('files.tree')).toBe(true);
    expect(isWorkspaceRead('files.copy')).toBe(false);
  });
  it('requires observed revisions and confined paths', () => {
    expect(() =>
      validateWorkspaceRequest('files.copy', {
        path: '/a',
        target: '/b',
        expectedRevision: '1:1',
      }),
    ).not.toThrow();
    expect(() =>
      validateWorkspaceRequest('files.copy', { path: '/a', target: '/b' }),
    ).toThrow();
    expect(() =>
      validateWorkspaceRequest('files.extract', {
        path: '/a.zip',
        target: '/../secret',
        expectedRevision: '1:1',
      }),
    ).toThrow();
  });
  it('validates every ZIP source and rejects extra fields or duplicates', () => {
    const good = {
      target: '/backup.zip',
      entries: [{ path: '/config', expectedRevision: '1:1' }],
    };
    expect(() => validateWorkspaceRequest('files.archive', good)).not.toThrow();
    expect(() =>
      validateWorkspaceRequest('files.archive', {
        ...good,
        entries: [...good.entries, ...good.entries],
      }),
    ).toThrow();
    expect(() =>
      validateWorkspaceRequest('files.archive', {
        ...good,
        entries: [
          { path: '/config', expectedRevision: '1:1', overwrite: true },
        ],
      }),
    ).toThrow();
  });
});
