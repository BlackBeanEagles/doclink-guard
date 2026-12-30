import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { compareAnchors } from './anchors.mjs';

const annotationLimit = 40;

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function revision(value) {
  return git('rev-parse', '--verify', '--end-of-options', `${value}^{commit}`).trim();
}

function diagnostic({ kind, fragment, before, after, oldLine, survivorLine }) {
  const anchor = `#${fragment}`;
  if (kind === 'retargeted') {
    return `${anchor} used to open "${before.join(' / ')}" and now opens "${after.join(' / ')}". The original section is now on line ${survivorLine}. Give the new repeated heading a distinct title or restore the original heading order.`;
  }
  if (kind === 'collision') {
    return `${anchor} now has multiple definitions. Keep the published fragment on its original section and rename or remove the duplicate anchor.`;
  }
  return `${anchor} from base line ${oldLine} disappeared. Restore the heading or add <a name="${fragment}"></a> at the replacement section.`;
}

function escapeAnnotation(value, property = false) {
  const escaped = value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  return property ? escaped.replaceAll(',', '%2C').replaceAll(':', '%3A') : escaped;
}

function run() {
  const { values } = parseArgs({
    options: { base: { type: 'string' }, head: { type: 'string' }, help: { type: 'boolean' } },
  });
  if (values.help) {
    console.log('Usage: node doclink-guard/check.mjs [--base REV] [--head REV]');
    return 0;
  }

  const baseRef = values.base ?? process.env.CHAINGUARD_BASE_REVISION;
  if (!baseRef) throw new Error('Pass --base REV or run in Chainguard Checks with a base revision.');
  const base = revision(baseRef);
  const head = revision(values.head ?? 'HEAD');
  const files = git('diff', '--no-ext-diff', '--no-relative', '--name-only', '-z', '--no-renames', '--diff-filter=M',
    base, head, '--', ':(glob,icase)**/*.md').split('\0').filter(Boolean);
  let count = 0;

  for (const file of files) {
    const findings = compareAnchors(git('show', `${base}:${file}`), git('show', `${head}:${file}`));
    for (const finding of findings) {
      count++;
      if (count > annotationLimit) continue;
      const location = `file=${escapeAnnotation(file, true)},line=${finding.line}`;
      console.log(`::error ${location}::${escapeAnnotation(diagnostic(finding))}`);
    }
  }

  console.log(`DocLink Guard: ${count} anchor regressions. Modified Markdown files scanned: ${files.length}.`);
  if (count > annotationLimit) console.log(`Showing the first ${annotationLimit} findings.`);
  return count ? 1 : 0;
}

try {
  process.exitCode = run();
} catch (error) {
  console.error(`DocLink Guard could not run: ${String(error.stderr || error.message).trim()}`);
  process.exitCode = 2;
}
