// Intentionally has no publishing, GitHub, hosting, DNS, or public-site binding.
// Every route requires Cloudflare's authenticated identity plus this exact list.
export const EDITORS = new Set(['heather@stiltzfl.com','eric.fletch@gmail.com']);
const MAX_UPLOAD=5*1024*1024;
const BASE_HEADERS={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self' blob: https://stiltzofflorida.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
function reply(data,status=200,type='application/json; charset=utf-8'){return new Response(type.startsWith('application/json')?JSON.stringify(data):data,{status,headers:{...BASE_HEADERS,'Content-Type':type}});}
async function bounded(request,max){const reader=request.body?.getReader();if(!reader)return new Uint8Array();const parts=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error('too_large');}parts.push(value);}}finally{reader.releaseLock();}const bytes=new Uint8Array(total);let at=0;for(const part of parts){bytes.set(part,at);at+=part.byteLength;}return bytes;}
export function imageType(b){if(b.length>12&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.length>12&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))return 'image/png';if(b.length>12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';return null;}
export function createHandler({catalog,html,script}){
 const fields=new Map(catalog.map(x=>[x.id,x]));
 return {async fetch(request,env,ctx){
  try{
   if(!ctx?.access)return reply({error:'Please sign in through the protected content dashboard.'},403);
   const identity=await ctx.access.getIdentity(),email=String(identity?.email||'').toLowerCase();
   if(!EDITORS.has(email))return reply({error:'This account does not have content editor access.'},403);
   const url=new URL(request.url),p=url.pathname;
   if(!['GET','HEAD','PUT','POST'].includes(request.method))return reply({error:'Method not allowed.'},405);
   if(['PUT','POST'].includes(request.method)&&request.headers.get('Origin')!==url.origin)return reply({error:'Please save from the content dashboard.'},403);
   if(p==='/'&&request.method==='GET')return reply(html,200,'text/html; charset=utf-8');
   if(p==='/app.js'&&request.method==='GET')return reply(script,200,'text/javascript; charset=utf-8');
   if(!env.CONTENT?.get||!env.CONTENT?.put)return reply({error:'Content storage is not connected yet. No changes have been saved.'},503);
   async function drafts(){const values=await Promise.all(catalog.map(async x=>{const obj=await env.CONTENT.get('draft/'+x.id);return obj?[x.id,await obj.json()]:null;}));return Object.fromEntries(values.filter(Boolean));}
   if(p==='/api/content'&&request.method==='GET')return reply({email,catalog,drafts:await drafts()});
   if(p==='/api/export'&&request.method==='GET')return reply({exportedAt:new Date().toISOString(),status:'Draft changes only; not published',catalog,drafts:await drafts()});
   if(p.startsWith('/media/')&&['GET','HEAD'].includes(request.method)){
    if(!/^\/media\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(p))return reply({error:'Image not found.'},404);
    const obj=await env.CONTENT.get(p.slice(1));if(!obj)return reply({error:'Image not found.'},404);
    return new Response(request.method==='HEAD'?null:obj.body,{headers:{...BASE_HEADERS,'Content-Type':obj.httpMetadata.contentType}});
   }
   const match=p.match(/^\/api\/(draft|upload)\/([a-z0-9-]+)$/),field=match&&fields.get(match[2]);
   if(!field)return reply({error:'Not found.'},404);
   if(match[1]==='upload'&&request.method==='POST'){
    if(field.kind!=='photo')return reply({error:'This field does not accept photos.'},400);
    let bytes;try{bytes=await bounded(request,MAX_UPLOAD);}catch{return reply({error:'Please choose an image smaller than 5 MB.'},413);}
    const type=imageType(bytes);if(!type||request.headers.get('Content-Type')!==type)return reply({error:'Only JPG, PNG and WebP photos are accepted.'},415);
    const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type],key='media/'+crypto.randomUUID()+'.'+ext;
    await env.CONTENT.put(key,bytes,{httpMetadata:{contentType:type},customMetadata:{editor:email,field:field.id,createdAt:new Date().toISOString()}});
    return reply({url:'/'+key},201);
   }
   if(match[1]==='draft'&&request.method==='PUT'){
    if(!(request.headers.get('Content-Type')||'').startsWith('application/json'))return reply({error:'Expected JSON.'},415);
    let body;try{body=JSON.parse(new TextDecoder().decode(await bounded(request,12000)));}catch{return reply({error:'Please check the submitted content.'},400);}
    if(!body||typeof body.value!=='string'||!['draft','review'].includes(body.status)||Object.keys(body).some(k=>!['value','status','revision'].includes(k)))return reply({error:'Invalid draft.'},400);
    const value=body.value.trim();if(!value||value.length>2400)return reply({error:'Text must contain 1–2400 characters.'},400);
    if(field.kind==='photo'){
     if(!/^\/media\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(value))return reply({error:'Upload a replacement photo using this dashboard.'},400);
     const photo=await env.CONTENT.head(value.slice(1));if(photo?.customMetadata?.field!==field.id)return reply({error:'Photo does not belong to this field.'},400);
    }
    const key='draft/'+field.id,old=await env.CONTENT.get(key),previous=old?await old.json():null;
    if((previous?.revision||null)!==(body.revision||null))return reply({error:'This draft was updated elsewhere. Reload before saving your changes.'},409);
    const draft={value,status:body.status,revision:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:email};
    const saved=await env.CONTENT.put(key,JSON.stringify(draft),{onlyIf:old?{etagMatches:old.etag}:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/json'}});
    if(!saved)return reply({error:'This draft changed while you were editing. Reload before saving.'},409);
    if(previous)await env.CONTENT.put('history/'+field.id+'/'+previous.revision+'.json',JSON.stringify(previous),{httpMetadata:{contentType:'application/json'}});
    return reply({draft});
   }
   return reply({error:'Method not allowed.'},405);
  }catch{return reply({error:'The dashboard is temporarily unavailable. Your live website has not been changed.'},503);}
 }};
}
