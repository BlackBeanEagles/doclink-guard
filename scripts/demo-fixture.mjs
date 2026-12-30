import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
}

export function createFixture(repo) {
  git(repo, 'init', '-q');
  git(repo, 'config', 'user.name', 'DocLink Guard fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  git(repo, 'config', 'commit.gpgsign', 'false');
  git(repo, 'config', 'core.autocrlf', 'false');

  const header = '# Changelog\n\n';
  const oldReleases = '## v2.2\n\n### Features\n\nAdds offline export.\n\n'
    + '## v2.1\n\n### Features\n\nAdds report sharing.\n';
  const write = (name, text) => writeFileSync(join(repo, name), text);
  const commit = (message) => {
    git(repo, 'add', '.');
    git(repo, 'commit', '-qm', message);
    return git(repo, 'rev-parse', 'HEAD');
  };

  write('bookmarks.md', '[Offline export](CHANGELOG.md#features)\n\n'
    + '[Report sharing](CHANGELOG.md#features-1)\n');
  write('CHANGELOG.md', header + oldReleases);
  const base = commit('Publish v2.2 and v2.1');

  const newRelease = '## v2.3\n\n### Features\n\nAdds audit filters.\n\n';
  write('CHANGELOG.md', header + newRelease + oldReleases);
  const broken = commit('Publish v2.3 with a repeated heading');

  write('CHANGELOG.md', header + newRelease.replace('### Features', '### Features in v2.3') + oldReleases);
  const fixed = commit('Preserve the published fragments');
  return { base, broken, fixed };
}
