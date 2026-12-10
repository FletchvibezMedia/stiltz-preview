import {CMS_EDITORS,validateDocument,rasterType,readLimited} from '../cms/schema.mjs';
import {transformContent} from '../cms/transform.mjs';
const EDITOR_HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob: https://stiltzofflorida.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
const cmsReply=(data,status=200,type='application/json; charset=utf-8')=>new Response(type.startsWith('application/json')?JSON.stringify(data):data,{status,headers:{...EDITOR_HEADERS,'Content-Type':type}});
async function cmsJSON(request){if(!(request.headers.get('Content-Type')||'').startsWith('application/json'))throw Error('Expected JSON content.');return JSON.parse(new TextDecoder().decode(await readLimited(request,1024*1024)));}
export function createEditorHandler({catalog,seed,html,script}){
 return {async fetch(request,env,ctx){
  try{
   if(!ctx?.access)return cmsReply({error:'Please sign in through the protected content dashboard.'},403);
   const identity=await ctx.access.getIdentity(),email=String(identity?.email||'').toLowerCase();if(!CMS_EDITORS.has(email))return cmsReply({error:'This account does not have content editor access.'},403);
   const url=new URL(request.url),path=url.pathname;if(!['GET','HEAD','PUT','POST'].includes(request.method))return cmsReply({error:'Method not allowed.'},405);
   if(['PUT','POST'].includes(request.method)&&request.headers.get('Origin')!==url.origin)return cmsReply({error:'Please save from the content dashboard.'},403);
   if(path==='/'&&request.method==='GET')return cmsReply(html,200,'text/html; charset=utf-8');
   if(path==='/app.js'&&request.method==='GET')return cmsReply(script,200,'application/javascript; charset=utf-8');
   if(!env.CONTENT?.get||!env.CONTENT?.put)return cmsReply({error:'Content storage is not connected. No changes have been saved.'},503);
   const load=async key=>{const object=await env.CONTENT.get(key);return {object,envelope:object?await object.json():null};};
   const archive=async(envelope,kind)=>{const key='history/'+Date.now()+'-'+crypto.randomUUID()+'.json';await env.CONTENT.put(key,JSON.stringify({...(envelope||{document:seed}),kind,archivedAt:new Date().toISOString(),archivedBy:email}),{httpMetadata:{contentType:'application/json'},customMetadata:{kind,editor:email}});};
   const checkMedia=async doc=>{for(const value of [...Object.values(doc.fields).map(v=>v?.src),...doc.posts.map(p=>p.image)])if(value?.startsWith('/cms-media/')){if(!await env.CONTENT.head(value.replace('/cms-media/','media/')))throw Error('A selected photo is missing. Please upload it again.');}};
   if(path==='/api/state'&&request.method==='GET'){
    const draft=await load('cms/draft.json'),published=await load('cms/published.json');return cmsReply({email,role:'Content editor',catalog,document:draft.envelope?.document||published.envelope?.document||seed,revision:draft.object?.etag||null,publishedRevision:published.object?.etag||null,publishedAt:published.envelope?.updatedAt||null,lockedPostSlugs:Object.fromEntries((published.envelope?.document.posts||[]).map(p=>[p.id,p.slug])),hasUnpublishedChanges:!!draft.object&&draft.object.etag!==published.envelope?.sourceRevision});
   }
   if(path==='/api/draft'&&request.method==='PUT'){
    const body=await cmsJSON(request),document=validateDocument(body.document,catalog);await checkMedia(document);const old=await load('cms/draft.json');
    if((old.object?.etag||null)!==(body.revision||null))return cmsReply({error:'Someone else updated this draft. Reload before saving.'},409);
    await archive(old.envelope,'draft');const envelope={document,revision:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:email};
    const saved=await env.CONTENT.put('cms/draft.json',JSON.stringify(envelope),{onlyIf:old.object?{etagMatches:old.object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
    if(!saved)return cmsReply({error:'The draft changed while saving. Reload before saving again.'},409);return cmsReply({revision:saved.etag,document,updatedAt:envelope.updatedAt});
   }
   if(path==='/api/publish'&&request.method==='POST'){
    const body=await cmsJSON(request),draft=await load('cms/draft.json'),published=await load('cms/published.json');
    if(!draft.object||draft.object.etag!==body.revision||(published.object?.etag||null)!==(body.publishedRevision||null))return cmsReply({error:'The content changed. Reload and review it before publishing.'},409);
    const document=validateDocument(draft.envelope.document,catalog);for(const old of published.envelope?.document.posts||[]){const next=document.posts.find(p=>p.id===old.id);if(next&&next.slug!==old.slug)throw Error('Published article URL names are protected. Contact Eric to change an existing URL.');}await checkMedia(document);await archive(published.envelope,'published');
    const envelope={document,sourceRevision:draft.object.etag,revision:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:email};
    const saved=await env.CONTENT.put('cms/published.json',JSON.stringify(envelope),{onlyIf:published.object?{etagMatches:published.object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
    if(!saved)return cmsReply({error:'Another update was published first. Reload before publishing.'},409);return cmsReply({publishedRevision:saved.etag,publishedAt:envelope.updatedAt});
   }
   if(path==='/api/history'&&request.method==='GET'){
    const list=await env.CONTENT.list({prefix:'history/',limit:1000,include:['customMetadata']});return cmsReply({versions:list.objects.sort((a,b)=>Date.parse(String(b.uploaded))-Date.parse(String(a.uploaded))).slice(0,40).map(o=>({key:o.key,date:o.uploaded,kind:o.customMetadata?.kind||'draft',editor:o.customMetadata?.editor||''}))});
   }
   if(path==='/api/restore'&&request.method==='POST'){
    const body=await cmsJSON(request);if(!/^history\/[0-9]+-[a-f0-9-]{36}\.json$/.test(body.key))return cmsReply({error:'Choose a saved revision.'},400);
    const history=await load(body.key);if(!history.object)return cmsReply({error:'Revision not found.'},404);const document=validateDocument(history.envelope.document,catalog),draft=await load('cms/draft.json');
    if((draft.object?.etag||null)!==(body.revision||null))return cmsReply({error:'The draft changed. Reload before restoring.'},409);await archive(draft.envelope,'draft');
    const envelope={document,revision:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:email,restoredFrom:body.key};const saved=await env.CONTENT.put('cms/draft.json',JSON.stringify(envelope),{onlyIf:draft.object?{etagMatches:draft.object.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});if(!saved)return cmsReply({error:'The draft changed. Reload before restoring.'},409);return cmsReply({document,revision:saved.etag});
   }
   if(path==='/api/upload'&&request.method==='POST'){
    let bytes;try{bytes=await readLimited(request,5*1024*1024);}catch{return cmsReply({error:'Choose a photo smaller than 5 MB.'},413);}const type=rasterType(bytes);if(!type||request.headers.get('Content-Type')!==type)return cmsReply({error:'Only JPG, PNG and WebP photos are accepted.'},415);
    const key='media/'+crypto.randomUUID()+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type]);const filename=decodeURIComponent(request.headers.get('X-File-Name')||'Photo').replace(/[\r\n<>]/g,'').slice(0,150);
    await env.CONTENT.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{editor:email,name:filename,date:new Date().toISOString()}});return cmsReply({src:'/'+key.replace('media/','cms-media/'),preview:'/'+key},201);
   }
   if(path==='/api/media'&&request.method==='GET'){const list=await env.CONTENT.list({prefix:'media/',limit:100,include:['customMetadata']});return cmsReply({photos:list.objects.map(o=>({src:'/'+o.key.replace('media/','cms-media/'),preview:'/'+o.key,name:o.customMetadata?.name||'Photo'}))});}
   if(/^\/media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)&&['GET','HEAD'].includes(request.method)){const object=await env.CONTENT.get(path.slice(1));if(!object)return cmsReply({error:'Photo not found.'},404);return new Response(request.method==='HEAD'?null:object.body,{headers:{...EDITOR_HEADERS,'Content-Type':object.httpMetadata.contentType}});}
   if(path==='/api/export'&&request.method==='GET'){const draft=await load('cms/draft.json');return cmsReply({document:draft.envelope?.document||seed,exportedAt:new Date().toISOString(),exportedBy:email});}
   if(path==='/preview'&&request.method==='GET'){
    let route=url.searchParams.get('page')||'/';if(!catalog.some(f=>f.path===route)&&!['/','/testimonials/','/blog/'].includes(route))return cmsReply({error:'Choose a page from the editor.'},400);
    const draft=await load('cms/draft.json'),document=validateDocument(draft.envelope?.document||seed,catalog);const selected=url.searchParams.get('post');if(selected){const post=document.posts.find(p=>p.id===selected);if(!post)return cmsReply({error:'Post not found.'},404);post.status='published';route='/blog/'+post.slug+'/';}
    const source=await fetch('https://stiltzofflorida.com'+(selected?'/blog/':route),{headers:{Accept:'text/html'}});if(!source.ok)return cmsReply({error:'The preview page is unavailable.'},503);
    for(const p of document.posts)if(p.image.startsWith('/cms-media/'))p.image=url.origin+p.image.replace('/cms-media/','/media/');
    const preview=transformContent(source,document,catalog,route,{previewOrigin:url.origin});const h=new Headers(EDITOR_HEADERS);h.set('Content-Type','text/html; charset=utf-8');h.set('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline' https://stiltzofflorida.com; img-src 'self' https://stiltzofflorida.com data:; font-src https://stiltzofflorida.com; base-uri 'none'; frame-ancestors 'none'");return new Response(preview.body,{headers:h});
   }
   return cmsReply({error:'Not found.'},404);
  }catch(error){return cmsReply({error:error instanceof SyntaxError?'Please check the content format.':error?.message||'The dashboard is temporarily unavailable.'},400);}
 }};
}
