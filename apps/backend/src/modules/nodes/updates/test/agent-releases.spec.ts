import {
  AgentReleases,
  selectAgentRelease,
  newerAgent,
} from '../agent-releases';
const release = (tag: string, extra = {}) => ({
  tag_name: tag,
  published_at: '2026-12-28T08:00:00Z',
  assets: [{ name: 'agent-update.json' }, { name: 'agent-update.sig' }],
  ...extra,
});
describe('Agent release selection and bounded checks', () => {
  it('orders versions rather than dates and separates stable from testing', () => {
    const raw = [
      release('v1.0.1'),
      release('v1.0.9'),
      release('v1.1.0-rc.2', { prerelease: true }),
      release('v4.0.0', { draft: true }),
      release('main'),
    ];
    expect(selectAgentRelease(raw, 'stable')?.version).toBe('1.0.9');
    expect(selectAgentRelease(raw, 'testing')?.version).toBe('1.1.0-rc.2');
    expect(newerAgent('1.0.0', '1.0.0-rc.9')).toBe(true);
    expect(newerAgent('1.0.1', 'dev')).toBe(false);
  });
  it('never treats a tag or unsigned asset as an installable package', () => {
    expect(
      selectAgentRelease([release('v1.0.1', { assets: [] })], 'stable')
        ?.signedPackage,
    ).toBe(false);
    expect(
      selectAgentRelease(
        [release('v1.0.1', { published_at: 'bad' })],
        'stable',
      ),
    ).toBeNull();
  });
  it('coalesces requests, retains a previous result on failure and refuses redirects', async () => {
    const fetcher = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([release('v1.0.1')]), {
        headers: { etag: 'etag' },
      }),
    );
    const client = new AgentReleases();
    try {
      const results = await Promise.all([
        client.get('stable', true),
        client.get('testing', true),
      ]);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(results[0].latest?.signedPackage).toBe(true);
      expect(fetcher.mock.calls[0][1]?.redirect).toBe('error');
      jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 6 * 3600000 + 1);
      fetcher.mockResolvedValue(new Response('', { status: 429 }));
      const retained = await client.get('stable');
      expect(retained.error).toBe('RATE_LIMITED');
      expect(retained.latest?.version).toBe('1.0.1');
    } finally {
      jest.restoreAllMocks();
    }
  });
});
