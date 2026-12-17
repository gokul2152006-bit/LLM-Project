import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {compile, optimize} from '@tailwindcss/node';

const source = new URL('./public/report.css', import.meta.url);
const compiler = await compile(await readFile(source, 'utf8'), {
  base: fileURLToPath(new URL('./public/', import.meta.url)),
  from: fileURLToPath(source),
  onDependency() {},
});
await writeFile(new URL('./dist/report.css', import.meta.url), optimize(compiler.build([]), {minify: true}).code);
