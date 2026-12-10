export const CMS_EDITORS = new Set(['heather@stiltzfl.com','eric.fletch@gmail.com']);
export const cmsEscape = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function cmsText(value,max,required=true){if(typeof value!=='string'||value.length>max|| (required&&!value.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw Error('Please check the text length and required fields.');return value.trim();}
export function cmsPhoto(src){return typeof src==='string'&&(/^\/cms-media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(src)||/^https:\/\/stiltzofflorida\.com\/(?:images|instagram)\/[a-zA-Z0-9_./%?=&-]+$/.test(src));}
export function validateDocument(input,catalog){
 if(!input||input.schema!==2||!input.fields||Array.isArray(input.fields)||!Array.isArray(input.testimonials)||!Array.isArray(input.posts)||Object.keys(input).some(k=>!['schema','fields','testimonials','posts'].includes(k)))throw Error('Invalid content document.');
 const allowed=new Map(catalog.map(f=>[f.id,f])),fields={};
 for(const [id,value] of Object.entries(input.fields)){
  const field=allowed.get(id);if(!field)throw Error('That part of the site is protected.');
  if(field.kind==='photo'){if(!value||Object.keys(value).some(k=>!['src','alt'].includes(k))||!cmsPhoto(value.src))throw Error('Choose a photo from the media library.');fields[id]={src:value.src,alt:cmsText(value.alt,250)};}
  else fields[id]=cmsText(value,field.maxLength||4000);
 }
 const ids=new Set();const checkId=id=>{if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{1,99}$/.test(id)||ids.has(id))throw Error('Each item needs a unique ID.');ids.add(id);return id;};
 const status=s=>{if(!['draft','published','archived'].includes(s))throw Error('Choose draft, published or archived.');return s;};
 if(input.testimonials.length>100||input.posts.length>100)throw Error('The content limit has been reached. Please contact Eric.');
 const testimonials=input.testimonials.map(t=>{
  if(!t||Object.keys(t).some(k=>!['id','name','location','quote','body','featured','status','context','kicker','tone'].includes(k))||typeof t.featured!=='boolean')throw Error('Invalid testimonial.');
  return {id:checkId(t.id),name:cmsText(t.name,160),location:cmsText(t.location,160,false),quote:cmsText(t.quote,1200),body:cmsText(t.body,20000),featured:t.featured,status:status(t.status),context:cmsText(t.context||'',4000,false),kicker:cmsText(t.kicker||'',160,false),tone:['moss','sand','ink','line','olive','paper','blue'].includes(t.tone)?t.tone:'moss'};
 });
 const slugs=new Set();const posts=input.posts.map(p=>{
  if(!p||Object.keys(p).some(k=>!['id','slug','title','excerpt','body','image','alt','date','status'].includes(k)))throw Error('Invalid blog post.');
  const slug=cmsText(p.slug,100);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slugs.has(slug))throw Error('Each blog post needs a unique URL name using lowercase letters, numbers and hyphens.');slugs.add(slug);
  const image=cmsText(p.image,300,false);if(image&&!cmsPhoto(image))throw Error('Choose a blog photo from the media library.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date)throw Error('Choose a valid date.');
  return {id:checkId(p.id),slug,title:cmsText(p.title,180),excerpt:cmsText(p.excerpt,500),body:cmsText(p.body,40000),image,alt:cmsText(p.alt,250,!!image),date:p.date,status:status(p.status)};
 });
 return {schema:2,fields,testimonials,posts};
}
export function referencedMedia(doc){const urls=new Set();for(const value of Object.values(doc.fields))if(value?.src)urls.add(value.src);for(const post of doc.posts)if(post.status==='published'&&post.image)urls.add(post.image);return urls;}
export function rasterType(b){if(b.length>12&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.length>12&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';if(b.length>12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';return null;}
export async function readLimited(request,limit){const reader=request.body?.getReader();if(!reader)return new Uint8Array();const parts=[];let total=0;try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw Error('File or content is too large.');}parts.push(value);}}finally{reader.releaseLock();}const result=new Uint8Array(total);let at=0;for(const part of parts){result.set(part,at);at+=part.length;}return result;}
