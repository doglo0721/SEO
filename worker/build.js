import { cp, mkdir, readdir, rm } from 'node:fs/promises';

await rm('dist/client', {recursive:true, force:true});
await mkdir('dist/client', {recursive:true});
for (const name of await readdir('dist')) {
  if (name.startsWith('.') || name === 'client' || name === 'server') continue;
  await cp('dist/' + name, 'dist/client/' + name, {recursive:true});
}
await mkdir('dist/server', {recursive:true});
for (const name of ['index.js','auth.js','data.js']) await cp('worker/' + name, 'dist/server/' + name);
await cp('dist/baccarat.js', 'dist/server/baccarat.js');
import { readFile, writeFile } from 'node:fs/promises';
await writeFile('dist/server/legacy.js', await readFile('dist/quiz-data.js','utf8') + '\nexport default quizEditions;\n');
await writeFile('dist/server/pages.js', 'export default '+JSON.stringify({
  login: await readFile('worker/admin-login.html','utf8'),
  panel: await readFile('worker/admin-panel.html','utf8')
})+';\n');

import {buildKnowledge} from '../editorial/build.mjs';
await buildKnowledge();
