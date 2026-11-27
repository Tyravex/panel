import { operationalError, operationalId } from '../operational-error';

describe('Safe operational diagnostics', () => {
  it.each(['P2024', 'P2028', 'ECONNRESET', '23514', '40P01'])(
    'retains recognized diagnostic code %s without raw exception data',
    (code) => {
      const error = Object.assign(
        new Error('postgres://password:secret@private-host'),
        { code, sql: 'private-query' },
      );
      expect(operationalError(error)).toEqual({
        errorType: 'Error',
        errorCode: code,
      });
      expect(JSON.stringify(operationalError(error))).not.toMatch(
        /password|secret|private/,
      );
    },
  );
  it('handles adapter causes and replaces unknown names, codes and messages', () => {
    expect(
      operationalError({
        name: 'PrismaClientInitializationError',
        errorCode: 'P1001',
        message: 'private connection details',
      }),
    ).toEqual({
      errorType: 'PrismaClientInitializationError',
      errorCode: 'P1001',
    });
    expect(
      operationalError({
        name: 'DriverAdapterError',
        cause: { originalCode: '23514' },
      }),
    ).toEqual({ errorType: 'DriverAdapterError', errorCode: '23514' });
    expect(
      operationalError({
        name: 'private-token',
        code: 'private-token',
        message: 'private-token',
      }),
    ).toEqual({ errorType: 'UnknownError', errorCode: 'UNCLASSIFIED' });
    expect(operationalError(null)).toEqual({
      errorType: 'UnknownError',
      errorCode: 'UNCLASSIFIED',
    });
    expect(operationalId('id\nsecret')).toBeNull();
  });
});
