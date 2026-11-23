import { BadRequestException, Injectable } from '@nestjs/common';
import { RemoteJsonService } from '@/infrastructure/http/remote-json.service';
import { record } from '@/modules/eggs/catalog/egg-catalog-options';
import type { ServiceGitProject } from '@shared/types';

@Injectable()
export class ServiceGitProjectService {
  constructor(private readonly remote: RemoteJsonService) {}
  async resolve(
    repositoryUrl: string,
    reference?: string,
    subdirectory = '.',
  ): Promise<ServiceGitProject> {
    if (
      !/^(?:\.|[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*)$/.test(subdirectory) ||
      subdirectory.length > 160 ||
      subdirectory.split('/').some((part) => part === '..' || part === '.git')
    )
      throw new BadRequestException('Invalid project subdirectory');
    let url: URL;
    try {
      url = new URL(repositoryUrl.trim());
    } catch {
      throw new BadRequestException('Invalid public GitHub repository URL');
    }
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'github.com' ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname)
    )
      throw new BadRequestException(
        'Use a public https://github.com/owner/repository URL without credentials',
      );
    const [owner, rawName] = url.pathname.split('/').filter(Boolean);
    const name = rawName.replace(/\.git$/, '');
    const repository = await this.remote.getJson(
      `https://api.github.com/repos/${owner}/${name}`,
    );
    if (
      !record(repository) ||
      repository.private !== false ||
      typeof repository.default_branch !== 'string'
    )
      throw new BadRequestException(
        'Only accessible public GitHub repositories are supported',
      );
    const ref = reference?.trim() || repository.default_branch;
    if (!/^[A-Za-z0-9_./-]{1,100}$/.test(ref) || ref.split('/').includes('..'))
      throw new BadRequestException('Invalid project reference');
    const commit = await this.remote.getJson(
      `https://api.github.com/repos/${owner}/${name}/commits/${encodeURIComponent(ref)}`,
    );
    if (
      !record(commit) ||
      typeof commit.sha !== 'string' ||
      !/^[a-f0-9]{40}$/.test(commit.sha)
    )
      throw new BadRequestException('Cannot resolve the project commit');
    return {
      repositoryUrl: `https://github.com/${owner}/${name}.git`,
      reference: ref,
      commit: commit.sha,
      subdirectory,
    };
  }
}
