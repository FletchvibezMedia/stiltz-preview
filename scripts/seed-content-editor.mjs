import fs from 'node:fs';import {annotateContent,decode} from '../cms/catalog-builder.mjs';
const routes=['/','/about-us/','/meet-the-team/','/gallery-of-installs-florida/','/installation/','/existing-homes/','/costs-and-planning/','/faqs/','/custom-colors/','/build-down-installations/','/landing-installations/','/stiltz-duo-alta-new-model/','/stiltz-duo-vista/','/stiltz-duo-classic/','/stiltz-duo-thru-car/','/stiltz-trio-alta-new-model/','/stiltz-trio-alta-thru-car/','/trio-alta-three-story/'];
const catalog=[];const {execFileSync}=await import('node:child_process');const fetchHTML=route=>execFileSync('curl',['-fsSL','--max-time','30','https://stiltzofflorida.com'+route],{maxBuffer:5*1024*1024}).toString();
for(const route of routes)annotateContent(fetchHTML(route),route,catalog);
const html=fetchHTML('/testimonials/'),home=fetchHTML('/'),plain=s=>decode(s.replace(/<[^>]*>/g,'').trim());
const testimonials=[...html.matchAll(/<article class="testimonial-story ([^"]*)"[^>]*>([\s\S]*?)<\/article>/g)].map(([raw,tone,body],i)=>{
 const name=plain(body.match(/<footer>[\s\S]*?<b>([\s\S]*?)<\/b>/)[1]),quoteMarkup=body.match(/<blockquote>([\s\S]*?)<\/blockquote>/)[1];
 const full=plain(quoteMarkup.replace(/<\/p>\s*<p>/g,'\n\n'));const id=raw.match(/id="([^"]+)"/)?.[1]||'review-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
 const quote=i===0?plain(home.match(/class="home-testimonial-slide"[\s\S]*?<blockquote>([\s\S]*?)<\/blockquote>/)[1]).replace(/^[“"]|[”"]$/g,''):full;
 return {id,name,location:plain(body.match(/<footer>[\s\S]*?<span>([\s\S]*?)<\/span>/)?.[1]||''),quote,body:full,featured:true,status:'published',context:plain(body.match(/class="testimonial-detail">([\s\S]*?)<\/p>/)?.[1]||''),kicker:plain(body.match(/class="testimonial-kicker">([\s\S]*?)<\/p>/)?.[1]||''),tone:tone.split(' ')[0]==='captain-letter'?'moss':tone.split(' ')[0]};
});
if(testimonials.length!==9)throw Error('Expected all nine existing reviews');
fs.writeFileSync('cms/catalog.json',JSON.stringify(catalog,null,2)+'\n');fs.writeFileSync('cms/seed.json',JSON.stringify({schema:2,fields:{},testimonials,posts:[]},null,2)+'\n');console.log('Imported',catalog.length,'editable fields and',testimonials.length,'existing testimonials');
