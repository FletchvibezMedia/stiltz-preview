import crypto from 'node:crypto';
export const decode=s=>s.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(_,c)=>c[0]==='#'?String.fromCodePoint(parseInt(c.slice(c[1].toLowerCase()==='x'?2:1),c[1].toLowerCase()==='x'?16:10)):({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[c.toLowerCase()]);
export function annotateContent(html,route,catalog){
 if(['/testimonials/','/stiltz-news/','/blog/','/contact-us/','/request-consultation/'].includes(route))return html;
 const title=decode((html.match(/<title>(.*?)<\/title>/)?.[1]||route).split('|')[0].trim());
 const main=html.match(/<main\b[\s\S]*?<\/main>/);if(!main)return html;const seen=new Map();
 const protectedParts=/<form\b[\s\S]*?<\/form>|<script\b[\s\S]*?<\/script>|<section class="home-testimonials"[\s\S]*?<\/section>|<section class="instagram-feed"[\s\S]*?<\/section>/g;
 const pieces=[];let at=0;for(const m of main[0].matchAll(protectedParts)){pieces.push({text:main[0].slice(at,m.index),edit:true},{text:m[0],edit:false});at=m.index+m[0].length;}pieces.push({text:main[0].slice(at),edit:true});
 const annotated=pieces.map(part=>!part.edit?part.text:part.text.replace(/<(p|h[1-4])\b([^>]*)>([^<]+)<\/\1>|<img\b([^>]*?)\/?\s*>/gi,(raw,tag,attrs,text,imageAttrs)=>{
  const photo=!!imageAttrs;let original,alt='';
  if(photo){const src=imageAttrs.match(/\bsrc="([^"]+)"/)?.[1];if(!src||! /\.(jpg|jpeg|png|webp)(?:\?|$)/i.test(src))return raw;original=new URL(decode(src),'https://stiltzofflorida.com/').href;if(!original.startsWith('https://stiltzofflorida.com/'))return raw;alt=decode(imageAttrs.match(/\balt="([^"]*)"/)?.[1]||'Photo');}
  else{original=decode(text).trim();if(original.length<12||original.length>4000||/class="[^"\n]*(?:eyebrow|kicker|status|signoff)/.test(attrs))return raw;}
  const hash=crypto.createHash('sha256').update(route+'|'+(photo?'photo':tag.toLowerCase())+'|'+original).digest('hex').slice(0,16),base='field-'+hash,number=seen.get(base)||0;seen.set(base,number+1);const id=base+(number?'-'+number:'');
  catalog.push({id,page:title,path:route,kind:photo?'photo':'text',label:(photo?alt:original).slice(0,100),original,alt,...(!photo?{maxLength:Math.max(200,Math.min(4000,original.length*4))}:{})});
  return raw.replace(/^<([a-z0-9]+)/i,`<$1 data-content-id="${id}"`);
 })).join('');return html.replace(main[0],annotated);
}
