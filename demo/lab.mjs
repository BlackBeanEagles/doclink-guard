import { compareAnchors } from '../doclink-guard/anchors.mjs';

const published = '## v2.2\n### Features\nOffline export\n\n## v2.1\n### Features\nReport sharing';
const addition = '## v2.3\n### Features\nAudit filters\n\n';
const samples = {
  release: [published, addition + published, addition.replace('Features', 'Features in v2.3') + published],
  rename: ['## Recovery codes\nSave a copy.', '## Backup codes\nSave a copy.',
    '<a name="recovery-codes"></a>\n\n## Backup codes\nSave a copy.'],
  custom: ['', ''],
};
const element = id => document.getElementById(id);
const base = element('base');
const proposal = element('proposal');
const fix = element('fix');
let active = 'release';

function render() {
  const findings = compareAnchors(base.value, proposal.value);
  const status = element('status');
  const report = element('report');
  const sample = samples[active];
  const ready = Boolean(base.value.trim());
  status.className = findings.length ? 'bad' : 'ok';
  status.textContent = ready ? (findings.length ? 'Failed · ' + findings.length + ' affected bookmark' +
    (findings.length === 1 ? '' : 's') : 'Passed · No anchor regressions detected') : 'Paste the published version to start';
  fix.hidden = !sample[2] || base.value !== sample[0] || proposal.value !== sample[1];
  element('hint').textContent = !ready ? 'Paste the proposed version on the right. Results update as you type.' :
    findings.length ? 'Review the original destination and the proposed change below.' :
    'The comparison found no lost, duplicated or redirected anchors in this example.';
  report.replaceChildren();
  for (const finding of findings.slice(0, 40)) {
    const row = document.createElement('div');
    row.className = 'result';
    const label = document.createElement('code');
    label.textContent = '#' + finding.fragment + ' · ' + finding.kind + ' · line ' + finding.line;
    const detail = document.createElement('div');
    if (finding.kind === 'retargeted') {
      detail.textContent = finding.before.join(' / ') + ' → ' + finding.after.join(' / ') +
        '. Original section now on line ' + finding.survivorLine + '.';
    } else {
      detail.textContent = finding.kind === 'removed' ? 'Restore the heading or preserve the old anchor above its replacement.' :
        'Give the additional anchor a unique name.';
    }
    row.append(label, detail);
    report.append(row);
  }
}

function select(name) {
  active = name;
  [base.value, proposal.value] = samples[name];
  for (const button of document.querySelectorAll('[data-case]')) {
    button.setAttribute('aria-pressed', String(button.dataset.case === name));
  }
  render();
}
for (const button of document.querySelectorAll('[data-case]')) {
  button.onclick = () => select(button.dataset.case);
}
for (const input of [base, proposal]) {
  input.oninput = () => {
    if (active === 'custom') samples.custom = [base.value, proposal.value];
    render();
  };
}
fix.onclick = () => {
  proposal.value = samples[active][2];
  render();
};
element('reset').onclick = () => {
  if (active === 'custom') samples.custom = ['', ''];
  select(active);
};
select(active);
