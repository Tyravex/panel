import { PanelBackupStore } from '../panel-backup.store';
import { postgresTool } from '../postgres-tools';

jest.mock('../postgres-tools', () => ({ postgresTool: jest.fn() }));

describe('Panel backup client readiness', () => {
  const previous = process.env.PANEL_BACKUP_KEY;
  beforeEach(() => {
    jest.resetAllMocks();
    process.env.PANEL_BACKUP_KEY = Buffer.alloc(32, 7).toString('base64');
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.PANEL_BACKUP_KEY;
    else process.env.PANEL_BACKUP_KEY = previous;
  });

  it('does not advertise readiness when only the dump client is installed', async () => {
    jest.mocked(postgresTool).mockImplementation((name) =>
      name === 'pg_restore'
        ? Promise.reject(new Error('POSTGRES_TOOL_UNAVAILABLE'))
        : Promise.resolve({
            source: 'native',
            executable: name,
            prefix: [],
            environment: {},
          }),
    );
    await expect(new PanelBackupStore().readiness()).resolves.toMatchObject({
      keyReady: true,
      ready: false,
      toolSource: null,
    });
  });

  it('checks both clients once within the readiness cache window', async () => {
    jest.mocked(postgresTool).mockResolvedValue({
      source: 'docker',
      executable: 'docker',
      prefix: [],
      environment: {},
    });
    const store = new PanelBackupStore();
    const [first, second] = await Promise.all([
      store.readiness(),
      store.readiness(),
    ]);
    expect(first).toEqual(second);
    expect(first).toMatchObject({ ready: true, toolSource: 'docker' });
    expect(postgresTool).toHaveBeenCalledTimes(2);
    expect(postgresTool).toHaveBeenCalledWith('pg_dump', expect.any(String));
    expect(postgresTool).toHaveBeenCalledWith('pg_restore', expect.any(String));
  });
});
