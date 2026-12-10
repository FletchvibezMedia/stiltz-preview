import fs from 'node:fs';import {bundleCMS} from '../cms/build.mjs';
const catalog=JSON.parse(fs.readFileSync('cms/catalog.json','utf8')),seed=JSON.parse(fs.readFileSync('cms/seed.json','utf8'));
fs.writeFileSync('editor/worker.mjs',bundleCMS('editor',{catalog,seed,html:fs.readFileSync('editor/portal.html','utf8'),script:fs.readFileSync('editor/app.js','utf8')}));
console.log('Built Stiltz content editor:',catalog.length,'editable fields');
