import { Client, type ClientConfig } from 'pg';
import { postgresServerMajor } from '../postgres-server-version';

jest.mock('pg', () => ({ Client: jest.fn() }));

describe('PostgreSQL server version probe', () => {
  const client = {
    connect: jest.fn<Promise<void>, []>(),
    query: jest.fn<Promise<{ rows: { version: string }[] }>, [string]>(),
    end: jest.fn<Promise<void>, []>(),
  };
  const constructor = Client as unknown as jest.Mock<Client, [ClientConfig]>;

  beforeEach(() => {
    jest.resetAllMocks();
    constructor.mockReturnValue(client as unknown as Client);
    client.connect.mockResolvedValue(undefined);
    client.end.mockResolvedValue(undefined);
  });

  it.each([
    ['150018', '15'],
    ['170006', '17'],
  ])(
    'selects the installed client family for server %s',
    async (version, major) => {
      client.query.mockResolvedValue({ rows: [{ version }] });
      await expect(
        postgresServerMajor({ host: 'fixture.invalid' }),
      ).resolves.toBe(major);
      expect(constructor).toHaveBeenCalledWith({
        host: 'fixture.invalid',
        connectionTimeoutMillis: 10000,
        query_timeout: 10000,
      });
      expect(client.end).toHaveBeenCalledTimes(1);
    },
  );

  it('rejects malformed version data and closes the connection', async () => {
    client.query.mockResolvedValue({ rows: [{ version: 'invalid' }] });
    await expect(postgresServerMajor({})).rejects.toThrow(
      'POSTGRES_SERVER_VERSION_INVALID',
    );
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  it.each(['connect', 'query'] as const)(
    'closes the client when %s fails',
    async (method) => {
      client[method].mockRejectedValue(new Error('Fixture connection failure'));
      await expect(postgresServerMajor({})).rejects.toThrow(
        'Fixture connection failure',
      );
      expect(client.end).toHaveBeenCalledTimes(1);
    },
  );
});
