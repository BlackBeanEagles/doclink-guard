import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createFixture, git } from './demo-fixture.mjs';

const { values } = parseArgs({ options: { lychee: { type: 'string' } } });
const lychee = values.lychee ? resolve(values.lychee) : 'lychee';
const check = fileURLToPath(new URL('../doclink-guard/check.mjs', import.meta.url));
const repo = mkdtempSync(join(tmpdir(), 'doclink-guard-demo-'));

function verify(label, command, args, expectedExit, expectedText) {
  const result = spawnSync(command, args, { cwd: repo, encoding: 'utf8' });
  if (result.error) throw result.error;
  const output = [result.stdout.trim(), result.stderr.trim()].filter(Boolean).join('\n');
  console.log(`\n${label} (exit ${result.status})\n${output}`);
  assert.equal(result.status, expectedExit, label);
  if (expectedText) assert.match(output, expectedText);
}

try {
  const { base, broken, fixed } = createFixture(repo);
  const lycheeFlags = ['--offline', '--include-fragments=anchor-only', '--no-progress'];

  git(repo, 'checkout', '-q', '--detach', broken);
  verify('Lychee version', lychee, ['--version'], 0);
  verify('Wrong destinations / Lychee', lychee, [...lycheeFlags, 'bookmarks.md'], 0, /2 OK|Successful\s+2/i);
  verify('Wrong destinations / DocLink Guard', process.execPath, [check, '--base', base], 1,
    /#features used to open "Changelog \/ v2\.2 \/ Features" and now opens "Changelog \/ v2\.3 \/ Features"/);

  writeFileSync(join(repo, 'missing.md'), '[Negative control](CHANGELOG.md#does-not-exist)\n');
  verify('Missing destination control / Lychee', lychee, [...lycheeFlags, 'missing.md'], 2, /does-not-exist/);

  git(repo, 'checkout', '-q', '--detach', fixed);
  verify('Repaired destinations / Lychee', lychee, [...lycheeFlags, 'bookmarks.md'], 0);
  verify('Repaired destinations / DocLink Guard', process.execPath, [check, '--base', base], 0,
    /0 anchor regression/);
} finally {
  rmSync(repo, { recursive: true, force: true });
}
