import { GithubSlugger, MarkdownIt } from './vendor/parser.mjs';

const markdown = new MarkdownIt({ html: true });
const standaloneAnchor = /^ {0,3}<a +(?:name|id)=(?:"([^"\s]+)"|'([^'\s]+)')\s*><\/a>\s*$/i;

function headingText(tokens) {
  return tokens.map((token) => {
    if (token.children) return headingText(token.children);
    if (['text', 'code_inline'].includes(token.type)) return token.content;
    if (['softbreak', 'hardbreak'].includes(token.type)) return ' ';
    return '';
  }).join('');
}

function addBinding(bindings, fragment, target) {
  const occurrences = bindings.get(fragment) ?? [];
  occurrences.push(target);
  bindings.set(fragment, occurrences);
}

function paragraphAnchors(lines, inline) {
  // A standalone tag can share a paragraph with neighboring prose. Only
  // count actual HTML token pairs, excluding literal text in code spans.
  const aliases = [];
  const positions = new Map();
  for (let line = inline.map[0]; line < inline.map[1]; line++) {
    const text = lines[line].trim();
    if (!standaloneAnchor.test(text)) continue;
    const rows = positions.get(text) ?? [];
    rows.push(line);
    positions.set(text, rows);
  }
  if (!positions.size) return aliases;
  for (const [index, child] of inline.children.entries()) {
    if (child.type !== 'html_inline') continue;
    const close = inline.children[index + 1];
    if (close?.type !== 'html_inline') continue;
    const markup = child.content + close.content;
    const line = positions.get(markup)?.shift();
    if (line === undefined) continue;
    const match = markup.match(standaloneAnchor);
    aliases.push({ fragment: match[1] ?? match[2], line });
  }
  return aliases;
}

function inventory(source) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const tokens = markdown.parse(lines.join('\n'), {});
  const slugger = new GithubSlugger();
  const bindings = new Map();
  const sections = [];
  const hierarchy = [];
  const aliases = [];

  for (const [index, token] of tokens.entries()) {
    if (token.type === 'heading_open') {
      const title = headingText(tokens[index + 1].children);
      const fragment = slugger.slug(title);
      if (token.level !== 0) continue;
      const level = Number(token.tag.slice(1));
      while (hierarchy.at(-1)?.level >= level) hierarchy.pop();
      const section = {
        level,
        title,
        path: [...hierarchy.map((parent) => parent.title), title],
        start: token.map[0],
        end: token.map[1],
      };
      hierarchy.push(section);
      sections.push(section);
      if (fragment) addBinding(bindings, fragment, { section, line: section.start + 1 });
    } else if (token.level === 0 && token.type === 'paragraph_open') {
      aliases.push(...paragraphAnchors(lines, tokens[index + 1]));
    }
  }

  const anchorLines = new Set(aliases.map(({ line }) => line));
  for (const [index, section] of sections.entries()) {
    const nextStart = sections[index + 1]?.start ?? lines.length;
    const body = lines.slice(section.end, nextStart)
      .filter((_, offset) => !anchorLines.has(section.end + offset)).join('\n').trim();
    section.key = JSON.stringify([section.path, body]);
  }

  let next = 0;
  for (const { fragment, line } of aliases) {
    while (sections[next]?.start <= line) next++;
    const following = sections[next];
    const adjacent = following && lines.slice(line + 1, following.start).every(
      (text, offset) => !text.trim() || anchorLines.has(line + 1 + offset),
    );
    addBinding(bindings, fragment, { section: adjacent ? following : undefined, line: line + 1 });
  }
  return { bindings, sections };
}

export function compareAnchors(beforeSource, afterSource) {
  const before = inventory(beforeSource);
  const after = inventory(afterSource);
  const oldCounts = new Map();
  const newSections = new Map();
  const findings = [];

  for (const section of before.sections) {
    oldCounts.set(section.key, (oldCounts.get(section.key) ?? 0) + 1);
  }
  for (const section of after.sections) {
    const matches = newSections.get(section.key) ?? [];
    matches.push(section);
    newSections.set(section.key, matches);
  }

  for (const [fragment, previous] of before.bindings) {
    if (previous.length !== 1) continue;
    const oldTarget = previous[0];
    const current = after.bindings.get(fragment) ?? [];
    const key = oldTarget.section?.key;
    const matches = newSections.get(key);
    const survivor = oldCounts.get(key) === 1 && matches?.length === 1 ? matches[0] : undefined;

    if (current.length === 0) {
      findings.push({
        kind: 'removed',
        fragment,
        line: survivor ? survivor.start + 1 : 1,
        oldLine: oldTarget.line,
        before: oldTarget.section?.path,
      });
    } else if (current.length > 1) {
      findings.push({ kind: 'collision', fragment, line: current[1].line });
    } else if (survivor && current[0].section && current[0].section !== survivor) {
      findings.push({
        kind: 'retargeted',
        fragment,
        line: current[0].line,
        before: oldTarget.section.path,
        after: current[0].section.path,
        survivorLine: survivor.start + 1,
      });
    }
  }
  return findings;
}
