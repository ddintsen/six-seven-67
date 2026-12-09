// Copies the production build into deploy/pages/ for GitHub Pages, which serves
// the67.click from the `gh-pages` branch. Generated: rebuild, never edit by hand.
//   npm run build && node scripts/prepare-pages.mjs
// Pages has no redirects, so each typed path gets a small page that opens the
// app's screen; /market/<id> and /polymarket/<id> are handled by 404.html.
// The robot does not run here: Pages serves files only.
import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(project, 'dist');
const target = path.join(project, 'deploy', 'pages');

if (!(await stat(path.join(dist, 'index.html')).catch(() => null))) throw new Error('Run npm run build first.');
await mkdir(target, { recursive: true });
for (const name of await readdir(target)) await rm(path.join(target, name), { recursive: true, force: true });
await cp(dist, target, { recursive: true });

await writeFile(path.join(target, 'CNAME'), 'the67.click\n');
await writeFile(path.join(target, '.nojekyll'), '');
for (const route of ['markets', 'portfolio', 'how', 'contract', 'status']) {
  await mkdir(path.join(target, route), { recursive: true });
  await writeFile(path.join(target, route, 'index.html'), [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<title>67</title>',
    '<meta name="robots" content="noindex">',
    `<script>location.replace('/#/${route}' + location.search)</script>`,
    `<meta http-equiv="refresh" content="0; url=/#/${route}">`,
    '</head>',
    `<body style="background:#0B0E0D;color:#E8EEEB"><a href="/#/${route}">Open 67</a></body>`,
    '</html>',
    '',
  ].join('\n'));
}
console.log(`deploy/pages ready: the build, CNAME the67.click and ${['markets', 'portfolio', 'how', 'contract', 'status'].length} typed paths.`);
