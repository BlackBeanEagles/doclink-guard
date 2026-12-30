import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareAnchors } from '../doclink-guard/anchors.mjs';
import { createFixture, git } from '../scripts/demo-fixture.mjs';

test('preserves an old fragment with a standalone custom anchor', () => {
  const before = '# Recovery codes\n\nDownload a copy.';
  const after = '<a name="recovery-codes"></a>\n\n# Backup codes\n\nDownload a copy.';
  assert.deepEqual(compareAnchors(before, after), []);
  assert.deepEqual(compareAnchors(before, after.split('\n\n').slice(1).join('\n\n'))
    .map(({ kind, fragment }) => [kind, fragment]), [['removed', 'recovery-codes']]);
});

test('keeps aliases next to prose and ignores literal aliases in multiline inline code', () => {
  const before = '# Recovery\n\nBody';
  const after = '# Backup\n\n<a name="recovery"></a>\nBody';
  assert.deepEqual(compareAnchors(before, after), []);
  const literal = '# Backup\n\n`\n<a name="recovery"></a>\n`';
  assert.equal(compareAnchors(before, literal)[0].kind, 'removed');
});

test('does not attach an alias to a later section across intervening text', () => {
  const before = '<a id="saved"></a>\n\n# One\n\nText\n\n# Two';
  const after = '# One\n\nText\n\n# Notes\n\n<a id="saved"></a>\nOther text\n# Two';
  assert.deepEqual(compareAnchors(before, after), []);
});

test('reordering distinct sections under identical headings retargets both bookmarks', () => {
  const first = '## Example\n\nFirst example.\n\n';
  const second = '## Example\n\nSecond example.\n\n';
  const result = compareAnchors(first + second, second + first);
  assert.deepEqual(result.map(({ fragment, survivorLine }) => [fragment, survivorLine]),
    [['example', 5], ['example-1', 1]]);
});

test('detects a new custom/generated anchor collision', () => {
  const before = '# Recovery\n\nKeep your codes.';
  const after = '# Recovery\n\nKeep your codes.\n\n<a name="recovery"></a>\n';
  assert.deepEqual(compareAnchors(before, after), [{ kind: 'collision', fragment: 'recovery', line: 5 }]);
});

test('handles Setext and formatted headings, ignores fenced lookalikes and accepts wording edits', () => {
  const before = 'API **Keys**\n=========\n\n```md\n## Not a heading\n```\n\nUse a local key.';
  const after = before.replace('Not a heading', 'Still code').replace('local key', 'test key');
  assert.deepEqual(compareAnchors(before, after), []);
  assert.deepEqual(compareAnchors(before, '').map(({ fragment }) => fragment), ['api-keys']);
});

test('does not guess where an indistinguishable section moved', () => {
  const repeated = '# Title\n\nOne paragraph.\n\n# Title\n\nOne paragraph.\n';
  assert.deepEqual(compareAnchors(repeated, '# Title\n\nNew content.\n\n' + repeated), []);
});

test('CLI reports both retargeted fragments, passes the repair and reads the Chainguard base', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'doclink-guard-test-'));
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  const { base, broken, fixed } = createFixture(repo);
  const check = fileURLToPath(new URL('../doclink-guard/check.mjs', import.meta.url));
  const run = (args, cwd = repo) => spawnSync(process.execPath, [check, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, CHAINGUARD_BASE_REVISION: base },
  });

  const failure = run(['--head', broken]);
  assert.equal(failure.status, 1, failure.stderr);
  assert.match(failure.stdout, /file=CHANGELOG\.md,line=5::#features used to open "Changelog \/ v2\.2 \/ Features"/);
  assert.match(failure.stdout, /#features-1 used to open "Changelog \/ v2\.1 \/ Features"/);
  assert.equal(run(['--head', fixed]).status, 0);
  assert.equal(run(['--base', 'missing']).status, 2);

  mkdirSync(join(repo, 'nested'));
  writeFileSync(join(repo, 'nested', 'source.txt'), 'new source file');
  git(repo, 'add', 'nested/source.txt');
  git(repo, 'commit', '-qm', 'Add unrelated source');
  const unrelated = run(['--base', fixed], join(repo, 'nested'));
  assert.equal(unrelated.status, 0, unrelated.stderr);
  assert.match(unrelated.stdout, /Modified Markdown files scanned: 0/);
});
