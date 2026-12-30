import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
const { outputFiles } = await build({
  entryPoints: ['demo/lab.mjs'], bundle: true, write: false, platform: 'browser',
});
const html = await readFile('demo/index.html', 'utf8');
const code = outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script');
const licenses = await readFile('doclink-guard/vendor/LICENSES.txt', 'utf8');
const standalone = html.replace('<script type="module" src="./lab.mjs"></script>',
  () => '<script>' + code + '</script>\n<!--' + licenses.replaceAll('--', '—') + '-->');
await writeFile(process.argv[2] ?? 'DocLink-Guard.html', standalone);
