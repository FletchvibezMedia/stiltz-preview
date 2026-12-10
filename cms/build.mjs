import fs from 'node:fs';import path from 'node:path';
export function bundleCMS(kind,config){
 const paths=['cms/schema.mjs','scripts/testimonial-content.mjs','cms/render.mjs','cms/transform.mjs',kind==='editor'?'editor/handler.mjs':'cms/public-handler.mjs'];
 const source=paths.map(p=>fs.readFileSync(p,'utf8').replace(/^import .*?;\s*$/gm,'')).join('\n');
 return source+'\nexport default '+(kind==='editor'?'createEditorHandler':'createPublicHandler')+'('+JSON.stringify(config)+');\n';
}
export function writeCMSRuntime(output,catalog){
 const seed=JSON.parse(fs.readFileSync('cms/seed.json','utf8'));
 fs.writeFileSync(path.join(output,'_worker.js'),bundleCMS('public',{catalog,seed}));
 fs.writeFileSync(path.join(output,'_routes.json'),JSON.stringify({version:1,include:['/*'],exclude:['/api/*','/images/*','/instagram/*','/_next/*','/*.css','/*.js','/*.svg','/*.woff2','/favicon.ico','/robots.txt']}));
 fs.writeFileSync(path.join(output,'content-catalog.json'),JSON.stringify(catalog));
}
