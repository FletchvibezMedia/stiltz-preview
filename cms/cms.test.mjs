import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';import {bundleCMS} from './build.mjs';import {validateDocument} from './schema.mjs';
const require=createRequire(import.meta.url),{Miniflare}=require('miniflare');
const catalog=JSON.parse(fs.readFileSync('cms/catalog.json')),seed=JSON.parse(fs.readFileSync('cms/seed.json'));
const fixture=()=>structuredClone(seed),config={catalog,seed,html:fs.readFileSync('editor/portal.html','utf8'),script:fs.readFileSync('editor/app.js','utf8')};
test('content schema rejects structural edits, unsafe photos, duplicate URLs, and invalid dates',()=>{
 assert.equal(validateDocument(seed,catalog).testimonials.length,9);
 for(const mutate of [d=>d.fields['html-layout']='<script>',d=>d.testimonials[0].id='../x',d=>d.testimonials[0].body='',d=>d.testimonials[0].status='deleted']){const d=fixture();mutate(d);assert.throws(()=>validateDocument(d,catalog));}
 const photo=catalog.find(f=>f.kind==='photo');const d=fixture();d.fields[photo.id]={src:'https://untrusted.example/a.jpg',alt:'Photo'};assert.throws(()=>validateDocument(d,catalog));
});
test('real R2 draft/publish/history flow is restricted, concurrency-safe and reversible',async()=>{
 // Only this test harness supplies identities. The production bundle always requires ctx.access.
 const source=bundleCMS('editor',config).replace('export default createEditorHandler(','const productionHandler = createEditorHandler(')+`\nexport default {fetch(request,env,ctx){const email=request.headers.get('X-Test-Email');return productionHandler.fetch(request,env,email?{access:{getIdentity:async()=>({email})}}:{});}};`;
 const mf=new Miniflare({modules:true,script:source,compatibilityDate:'2026-08-01',r2Buckets:['CONTENT'],cf:false});
 const request=(path,method='GET',body,extra={})=>mf.dispatchFetch('https://editor.example'+path,{method,headers:{Origin:'https://editor.example','Content-Type':'application/json','X-Test-Email':'heather@stiltzfl.com',...extra},...(body?{body:JSON.stringify(body)}:{})});
 try{
  assert.equal((await mf.dispatchFetch('https://editor.example/api/state',{headers:{'Cf-Access-Authenticated-User-Email':'heather@stiltzfl.com'}})).status,403);
  assert.equal((await request('/api/state','GET',null,{'X-Test-Email':'stranger@example.com'})).status,403);
  assert.equal((await request('/api/publish','POST',{}, {Origin:'https://evil.example'})).status,403);
  assert.equal((await request('/api/state','DELETE')).status,405);
  const initial=await (await request('/api/state')).json();assert.equal(initial.revision,null);assert.equal(initial.document.testimonials.length,9);
  const draft=fixture();draft.fields[catalog.find(f=>f.kind==='text').id]='A safe content change.';
  let response=await request('/api/draft','PUT',{document:draft,revision:null});assert.equal(response.status,200,await response.clone().text());let saved=await response.json();
  assert.equal((await request('/api/draft','PUT',{document:draft,revision:null})).status,409);
  assert.equal((await request('/api/publish','POST',{revision:'stale',publishedRevision:null})).status,409);
  response=await request('/api/publish','POST',{revision:saved.revision,publishedRevision:null});assert.equal(response.status,200,await response.clone().text());const published=await response.json();
  const state=await (await request('/api/state')).json();assert.equal(state.hasUnpublishedChanges,false);assert.equal(state.publishedRevision,published.publishedRevision);
  const history=await (await request('/api/history')).json();assert(history.versions.length>=2);const baseline=history.versions.find(v=>v.kind==='published');
  response=await request('/api/restore','POST',{key:baseline.key,revision:saved.revision});assert.equal(response.status,200);const restored=await response.json();assert.deepEqual(restored.document.fields,{});
  const after=await (await request('/api/state')).json();assert(after.hasUnpublishedChanges);assert.equal(after.publishedRevision,published.publishedRevision,'Restoring must not publish');
  const bucket=await mf.getR2Bucket('CONTENT');assert.equal((await (await bucket.get('cms/published.json')).json()).document.fields[catalog.find(f=>f.kind==='text').id],'A safe content change.');
  const bad=fixture();bad.fields[catalog.find(f=>f.kind==='photo').id]={src:'/cms-media/00000000-0000-4000-8000-000000000000.jpg',alt:'Missing photo'};assert.equal((await request('/api/draft','PUT',{document:bad,revision:restored.revision})).status,400);
 }finally{await mf.dispose();}
});
test('published content is escaped and rendered in HTML; drafts and unused media remain private',async()=>{
 const field=catalog.find(f=>f.kind==='text'&&f.path==='/'),photo=catalog.find(f=>f.kind==='photo'&&f.path==='/');
 const html=`<!doctype html><html><head><title>Original title</title><meta name="description" content="Original"><link rel="canonical" href="https://stiltzofflorida.com/"></head><body><main><p data-content-id="${field.id}">Original text</p><img data-content-id="${photo.id}" src="/old.jpg" srcset="/old-small.webp 480w" data-full-src="/old-full.webp" width="100" height="200" alt="Old"><section data-testimonial-carousel></section><section class="testimonial-stories"></section><main data-cms-blog></main></main></body></html>`;
 const source=bundleCMS('public',{catalog,seed});const mf=new Miniflare({modules:true,script:source,compatibilityDate:'2026-08-01',r2Buckets:['CONTENT'],cf:false,serviceBindings:{ASSETS:async request=>new Response(new URL(request.url).pathname==='/sitemap.xml'?'<urlset></urlset>':html,{headers:{'Content-Type':new URL(request.url).pathname==='/sitemap.xml'?'application/xml':'text/html'}})}});
 try{
  const bucket=await mf.getR2Bucket('CONTENT');assert((await (await mf.dispatchFetch('https://stiltzofflorida.com/')).text()).includes('Original text'));
  const doc=fixture();doc.fields[field.id]='<script>alert("no")</script>';doc.fields[photo.id]={src:'/cms-media/00000000-0000-4000-8000-000000000000.jpg',alt:'New & safe'};
  doc.testimonials[0].name='<img src=x onerror=alert(1)>';doc.posts.push({id:'post-test',slug:'new-story',title:'A new story',excerpt:'Our local story',body:'First paragraph.\n\nSecond paragraph.',image:'',alt:'',date:'2026-12-10',status:'published'});
  await bucket.put('cms/draft.json',JSON.stringify({document:doc}));assert((await (await mf.dispatchFetch('https://stiltzofflorida.com/')).text()).includes('Original text'),'Drafts must not affect public HTML');
  await bucket.put('cms/published.json',JSON.stringify({document:doc,revision:'test-revision'}));
  let response=await mf.dispatchFetch('https://stiltzofflorida.com/'),text=await response.text();assert(text.includes('&lt;script&gt;'));assert(!text.includes('<script>alert'));assert(text.includes('&lt;img src=x'));assert(/alt="New (?:&amp;|&) safe"/.test(text));assert.equal(response.headers.get('X-Stiltz-Content-Revision'),'test-revision');assert(!text.includes('/old-small.webp'));assert(!text.includes('/old-full.webp'));
  text=await (await mf.dispatchFetch('https://stiltzofflorida.com/blog/new-story/')).text();assert(text.includes('<title>A new story | Stiltz of Florida</title>'));assert(text.includes('Second paragraph.'));assert(text.includes('https://stiltzofflorida.com/blog/new-story/'));
  assert.equal((await mf.dispatchFetch('https://stiltzofflorida.com/blog/not-published/')).status,404);
  text=await (await mf.dispatchFetch('https://stiltzofflorida.com/sitemap.xml')).text();assert(text.includes('/blog/new-story/'));assert(text.includes('<loc>https://stiltzofflorida.com/blog/</loc>'));
  assert.equal((await mf.dispatchFetch('https://stiltzofflorida.com/cms-media/11111111-1111-4111-8111-111111111111.jpg')).status,404);
  await bucket.put('cms/published.json','invalid');assert((await (await mf.dispatchFetch('https://stiltzofflorida.com/')).text()).includes('Original text'),'Storage problems must retain the approved static site');
 }finally{await mf.dispose();}
});
