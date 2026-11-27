import { decodeWorkspaceArguments } from '../workspace-arguments';

describe('Stored workspace argument delivery', () => {
  it('preserves structured operation arguments', () => {
    expect(decodeWorkspaceArguments('{"path":"/.env","offset":0}')).toEqual({
      path: '/.env',
      offset: 0,
    });
  });
  it.each(['null', '[]', '"private-content"', '123', 'true'])(
    'rejects a non-object stored request before delivery: %s',
    (value) => {
      expect(() => decodeWorkspaceArguments(value)).toThrow(
        'Invalid workspace arguments',
      );
    },
  );
});
