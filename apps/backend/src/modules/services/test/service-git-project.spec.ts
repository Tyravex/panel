import { ServiceGitProjectService } from '../configuration/service-git-project.service';
import type { RemoteJsonService } from '@/infrastructure/http/remote-json.service';

describe('Public Git project resolution', () => {
  const remote = { getJson: jest.fn() };
  const resolver = new ServiceGitProjectService(
    remote as unknown as RemoteJsonService,
  );
  beforeEach(() => remote.getJson.mockReset());
  it('uses the actual default branch and pins its commit', async () => {
    remote.getJson
      .mockResolvedValueOnce({ private: false, default_branch: 'Master' })
      .mockResolvedValueOnce({ sha: 'a'.repeat(40) });
    await expect(
      resolver.resolve('https://github.com/ZabKoz/CaseWise', undefined, 'bot'),
    ).resolves.toEqual({
      repositoryUrl: 'https://github.com/ZabKoz/CaseWise.git',
      reference: 'Master',
      commit: 'a'.repeat(40),
      subdirectory: 'bot',
    });
    expect(remote.getJson).toHaveBeenLastCalledWith(
      'https://api.github.com/repos/ZabKoz/CaseWise/commits/Master',
    );
  });
  it.each([
    'http://github.com/a/b',
    'https://user:password@github.com/a/b',
    'https://localhost/a/b',
    'https://github.com/a/b?token=secret',
  ])('rejects unsafe source %s without a network request', async (url) => {
    await expect(resolver.resolve(url)).rejects.toThrow();
    expect(remote.getJson).not.toHaveBeenCalled();
  });
  it('rejects private repositories and parent traversal', async () => {
    remote.getJson.mockResolvedValue({ private: true });
    await expect(resolver.resolve('https://github.com/a/b')).rejects.toThrow();
    remote.getJson.mockClear();
    await expect(
      resolver.resolve('https://github.com/a/b', 'main', '../bot'),
    ).rejects.toThrow();
    expect(remote.getJson).not.toHaveBeenCalled();
  });
});
