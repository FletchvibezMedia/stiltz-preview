import {validateDocument,referencedMedia} from './schema.mjs';
import {publishedPosts} from './render.mjs';
import {transformContent} from './transform.mjs';
export function createPublicHandler({catalog,seed}){
 return {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(!['GET','HEAD'].includes(request.method))return env.ASSETS.fetch(request);
  if(/^\/blog\/[a-z0-9-]+$/.test(path)){url.pathname+='/';return Response.redirect(url.toString(),308);}
  if(!env.CONTENT?.get)return env.ASSETS.fetch(request);
  let snapshot;try{const obj=await env.CONTENT.get('cms/published.json');if(!obj)return env.ASSETS.fetch(request);snapshot=await obj.json();snapshot.document=validateDocument(snapshot.document,catalog);}catch{return env.ASSETS.fetch(request);}
  const doc=snapshot.document;
  if(path.startsWith('/cms-media/')){
   if(!/^\/cms-media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)||!referencedMedia(doc).has(path))return new Response('Not found',{status:404});
   const object=await env.CONTENT.get(path.replace('/cms-media/','media/'));if(!object)return new Response('Not found',{status:404});
   return new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':object.httpMetadata.contentType,'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=31536000, immutable'}});
  }
  if(path==='/sitemap.xml'){
   const original=await env.ASSETS.fetch(request);const xml=(await original.text()).replace('</urlset>',(publishedPosts(doc).length?'<url><loc>https://stiltzofflorida.com/blog/</loc></url>':'')+publishedPosts(doc).map(p=>'<url><loc>https://stiltzofflorida.com/blog/'+p.slug+'/</loc><lastmod>'+p.date+'</lastmod></url>').join('')+'</urlset>');return new Response(request.method==='HEAD'?null:xml,{headers:{'Content-Type':'application/xml','Cache-Control':'no-store'}});
  }
  const slug=path.match(/^\/blog\/([a-z0-9-]+)\/$/)?.[1];
  if(slug&&!publishedPosts(doc).some(p=>p.slug===slug))return new Response('This article is not available.',{status:404,headers:{'X-Robots-Tag':'noindex','Content-Type':'text/plain'}});
  const response=await env.ASSETS.fetch(slug?new Request(new URL('/blog/',url),request):request);
  if(!response.ok||!(response.headers.get('Content-Type')||'').includes('text/html'))return response;
  try{const changed=transformContent(response,doc,catalog,path);const h=new Headers(changed.headers);h.set('Cache-Control','no-store');h.delete('ETag');h.delete('Content-Length');h.set('X-Stiltz-Content-Revision',snapshot.revision);return new Response(request.method==='HEAD'?null:changed.body,{status:changed.status,headers:h});}catch{return env.ASSETS.fetch(request);}
 }};
}
