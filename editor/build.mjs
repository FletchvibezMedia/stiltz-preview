import fs from 'node:fs';
import path from 'node:path';
const root=path.dirname(new URL(import.meta.url).pathname);
const handler=fs.readFileSync(path.join(root,'handler.mjs'),'utf8');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.json'),'utf8'));
const html=fs.readFileSync(path.join(root,'portal.html'),'utf8');
const script=fs.readFileSync(path.join(root,'app.js'),'utf8');
fs.writeFileSync(path.join(root,'worker.mjs'),handler+'\nexport default createHandler('+JSON.stringify({catalog,html,script})+');\n');
