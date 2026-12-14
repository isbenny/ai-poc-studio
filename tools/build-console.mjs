import { build } from 'esbuild';
import { readFile, readdir, writeFile } from 'node:fs/promises';
const { metafile } = await build({
  entryPoints: ['tools/console.jsx'],
  outfile: 'console.mjs',
  bundle: true,
  minify: true,
  format: 'esm',
  define: { 'process.env.NODE_ENV': '"production"' },
  metafile: true,
  target: 'es2022',
  legalComments: 'eof',
});
// Keep bundled legal comments readable across Git whitespace settings.
const bundle = await readFile('console.mjs', 'utf8');
await writeFile('console.mjs', bundle.replace(/^  \t/gm, '    '));
const deps = new Set(
  Object.keys(metafile.outputs['console.mjs'].inputs)
    .map(
      (file) =>
        file.match(/^(.+?node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1] ||
        file.match(/^(node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1],
    )
    .filter(Boolean),
);
let notice = '';
for (const dir of [...deps].sort()) {
  const { name, version, license } = JSON.parse(await readFile(dir + '/package.json', 'utf8'));
  const licenseRoot = name === '@ant-design/icons-svg' ? 'node_modules/@ant-design/icons' : dir;
  const file = (await readdir(licenseRoot)).find((f) => /^(license|licence)(\..+)?$/i.test(f));
  notice +=
    [
      name + ' ' + version + ' · ' + license,
      file
        ? (await readFile(licenseRoot + '/' + file, 'utf8'))
            .trim()
            .replace(/\r\n?/g, '\n')
            .replace(/[ \t]+$/gm, '')
        : 'https://www.npmjs.com/package/' + name + '/v/' + version,
    ].join('\n') + '\n\n';
  if (!file) console.log('See upstream license:', name);
}
await writeFile('NOTICE.txt', notice.trimEnd() + '\n');
