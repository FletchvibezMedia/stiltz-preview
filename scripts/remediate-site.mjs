import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {pageMetadata,archiveRoutes} from './site-metadata.mjs';
import {load} from './html-document.mjs';
const require=createRequire(import.meta.url);
const origin='https://stiltzofflorida.com';
export const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
export async function remediateSite(output){
 const sharp=require('sharp');
 const discarded=['images/models/trio-alta-thru-car/thru-car-main-clean.png','images/models/duo-alta/white-finish/white-install-07.jpg','images/installations/build-down/5124.png','images/installations/landing/5136.png','images/installations/landing/5153.jpg'];
 let navigation=fs.readFileSync(path.join(output,'static-navigation.js'),'utf8');
 // Apply in HTML the same approved replacements the live browser already uses.
 for(const route of ['/stiltz-trio-alta-thru-car/','/trio-alta-three-story/','/compare/','/about-us/']){
  const escaped=route.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  navigation=navigation.replace(new RegExp("  if \\(path === '"+escaped+"'\\) \\{[\\s\\S]*?\\n  \\}\\n",'g'),'');
 }
 navigation=navigation.replace(/const whiteDuoImages = Array\.from\([\s\S]*?\n  `[^`]+`\);\n/,'');
 const files=walk(output).filter(f=>f.endsWith('index.html'));
 for(const file of files){
  const route='/'+path.relative(output,file).replaceAll(path.sep,'/').replace(/index\.html$/,'');
  const $=load(fs.readFileSync(file,'utf8'));const meta=pageMetadata[route];if(!meta)throw Error('Missing metadata '+route);
  $('title').text(meta[0]);
  const setMeta=(key,value)=>{let e=$(`meta[name="${key}"],meta[property="${key}"]`);if(!e.length){e=$('<meta>').attr(key.startsWith('og:')?'property':'name',key).appendTo('head');}e.attr('content',value);};
  setMeta('description',meta[1]);setMeta('og:title',meta[0]);setMeta('og:description',meta[1]);setMeta('og:url',origin+route);setMeta('twitter:title',meta[0]);setMeta('twitter:description',meta[1]);setMeta('twitter:card','summary_large_image');
  if(route==='/blog/')setMeta('robots','noindex,follow');
  // The captured financing poster returns 404; let the existing video show its own frame.
  $('video[poster]').each((i,e)=>{const poster=$(e).attr('poster');if(poster==='/images/financing-video-poster.jpg'&&!fs.existsSync(path.join(output,poster)))$(e).removeAttr('poster');});
  if(route==='/compare/')$('main h2').filter((i,e)=>$(e).text().includes('Compare the footprints')).first().attr('id','footprint-reference');
  if(route==='/stiltz-trio-alta-thru-car/'){
   $('.variant-hero img').attr('src','images/models/trio-alta-thru-car/client-install-01-clean.png').attr('alt','Trio Alta Thru-Car installed at a finished Florida landing');
   $('.variant-media img').each((i,e)=>{for(const n of ['01','02'])if(($(e).attr('src')||'').includes('/client-install-'+n+'.jpg'))$(e).attr('src','images/models/trio-alta-thru-car/client-install-'+n+'-clean.png');});
  }
  if(route==='/compare/')$('img[src*="thru-car-main-clean"]').attr('src','images/models/trio-alta-thru-car/client-install-01-clean.png').attr('alt','Trio Alta Thru-Car installed at a finished Florida landing');
  if(route==='/trio-alta-three-story/')$('img').each((i,e)=>{const src=$(e).attr('src')||'';for(const n of ['middle-level-enclosure-glass','three-story-detail-03'])if(src.includes('/'+n+'.jpg'))$(e).attr('src',src.replace(n+'.jpg',n+'-clean.jpg'));});
  if(route==='/about-us/')$('.about-hero img').attr('src','images/team/current/heather.png').attr('alt','Heather Howden, President of Stiltz of Florida');
  if(route==='/stiltz-news/'){
   const section=$('<section class="audit-resource-archive"><p class="eyebrow">From our Florida archive</p><h2>More home elevator planning resources.</h2><ul></ul></section>');
   for(const r of archiveRoutes)section.find('ul').append($('<li>').append($('<a>').attr('href',r.slice(1)).text(pageMetadata[r][0].split(' | ')[0])));
   $('main').append(section);
  }
  if(['/contact-us/','/request-consultation/'].includes(route))$('form').append('<p class="audit-inquiry-note">Your details go to Stiltz of Florida so our team can respond to your request.</p>');
  const existing=$('script[type="application/ld+json"]').first();let business=JSON.parse(existing.text());business['@id']=origin+'/#business';business.logo=origin+'/images/stiltz-of-florida-logo.png';business.image=business.logo;business.sameAs=['https://www.instagram.com/stiltz_of_florida/','https://www.tiktok.com/@stiltz.of.florida'];existing.text(JSON.stringify(business).replaceAll('<','\\u003c'));
  const graph=[{'@type':'WebPage','@id':origin+route+'#webpage',url:origin+route,name:meta[0],description:meta[1],about:{'@id':business['@id']}}];
  if(route!=='/')graph.push({'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin+'/'},{'@type':'ListItem',position:2,name:$('h1').first().text().replace(/\s+/g,' ').trim(),item:origin+route}]});
  $('head').append($('<script type="application/ld+json" data-page-schema>').text(JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')));
  $('head').append('<link rel="stylesheet" href="site-quality.css?v=1">');
  fs.writeFileSync(file,$.html());$.close();
 }
 for(const rel of discarded)fs.rmSync(path.join(output,rel),{force:true});
 const imageMap={};let originalBytes=0,fallbackBytes=0;
 for(const f of walk(output).filter(f=>/\.(jpe?g|png)$/i.test(f))){
  const bytes=fs.readFileSync(f),rel=path.relative(output,f).split(path.sep).join('/');
  const input=sharp(bytes,{failOn:'warning'});try{await input.clone().raw().toBuffer();}catch(e){throw Error('Invalid image '+rel+': '+e.message);}const metadata=await input.metadata();
  const orientedWidth=metadata.orientation>=5&&metadata.orientation<=8?metadata.height:metadata.width,orientedHeight=metadata.orientation>=5&&metadata.orientation<=8?metadata.width:metadata.height;
  const hash=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16);const widths=[...new Set([480,960,1600,orientedWidth].filter(w=>w<=orientedWidth))].sort((a,b)=>a-b);const variants=[];
  for(const width of widths){const dest='images/optimized/'+rel+'/'+hash+'-'+width+'.webp';const abs=path.join(output,dest);fs.mkdirSync(path.dirname(abs),{recursive:true});if(!fs.existsSync(abs))await sharp(bytes,{failOn:'warning'}).rotate().resize({width,withoutEnlargement:true}).webp({quality:86,effort:5}).toFile(abs);variants.push({width,src:dest});}
  const fallback=variants.find(v=>v.width>=960)||variants.at(-1);imageMap['/'+rel]={src:fallback.src,srcset:variants.map(v=>v.src+' '+v.width+'w').join(', '),full:variants.at(-1).src,width:orientedWidth,height:orientedHeight,inputSha256:crypto.createHash('sha256').update(bytes).digest('hex')};originalBytes+=bytes.length;fallbackBytes+=fs.statSync(path.join(output,fallback.src)).size;
 }
 for(const file of files){const $=load(fs.readFileSync(file,'utf8'));$('img').each((i,e)=>{const el=$(e),src=el.attr('src');if(!src)return;const url=new URL(src,origin+'/');if(url.origin!==origin)return;const item=imageMap[url.pathname];if(!item)return;el.attr('src',item.src).attr('srcset',item.srcset).attr('sizes','(max-width: 900px) calc(100vw - 48px), 50vw').attr('width',item.width).attr('height',item.height).attr('data-full-src',item.full);});
  const hero=$('main img').first();if(hero.length&&!hero.closest('.native-social-grid').length)hero.attr('fetchpriority','high').attr('loading','eager');
  const image=$('main img').first().attr('data-full-src')||'images/stiltz-of-florida-logo.png';for(const key of ['og:image','twitter:image'])$('<meta>').attr(key.startsWith('og:')?'property':'name',key).attr('content',origin+'/'+image.replace(/^\//,'')).appendTo('head');
  fs.writeFileSync(file,$.html());$.close();
 }
 navigation=navigation.replace('image.alt = `${label}, view ${index + 1}`;', 'image.alt = `${label}, view ${index + 1}`; image.setAttribute("aria-label", "Enlarge " + image.alt);');
 navigation=navigation.replace('image.src = images[index];','setProductionImage(image, images[index]);').replace('expanded.src = image.currentSrc || image.src;','expanded.src = image.dataset.fullSrc || image.currentSrc || image.src;');
 navigation=navigation.replace('  const overlay = document.createElement(\'div\');',"  const previousFocus = document.activeElement;\n  const oldOverflow = document.body.style.overflow;\n  document.body.style.overflow = 'hidden';\n  const overlay = document.createElement('div');");
 navigation=navigation.replace('    overlay.remove();',"    overlay.remove();\n    document.body.style.overflow = oldOverflow;\n    if (previousFocus?.isConnected) previousFocus.focus({preventScroll:true});");
 navigation=navigation.replace("  const onKeyDown = (event) => { if (event.key === 'Escape') dismiss(); };","  const onKeyDown = (event) => { if (event.key === 'Escape') dismiss(); else if (event.key === 'Tab') { event.preventDefault(); close.focus(); } };");
 navigation+=`\nconst productionImageMap=${JSON.stringify(imageMap)};\nfunction setProductionImage(image,src){const entry=productionImageMap[new URL(src,location.origin).pathname];image.removeAttribute('srcset');image.removeAttribute('data-full-src');if(!entry){image.src=src;return;}image.src=entry.src;image.srcset=entry.srcset;image.sizes='(max-width: 900px) calc(100vw - 48px), 50vw';image.width=entry.width;image.height=entry.height;image.dataset.fullSrc=entry.full;}\ndocument.addEventListener('DOMContentLoaded',()=>{const selector='main figure img, .model-photo-carousel img, .installation-carousel img, .gallery img, .curated-gallery img, .real-homes-gallery img';document.querySelectorAll(selector).forEach(image=>{image.tabIndex=0;image.setAttribute('role','button');image.setAttribute('aria-haspopup','dialog');image.setAttribute('aria-label','Enlarge '+(image.alt||'installation photo'));image.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openGalleryLightbox(image);}});});});\n`;
 fs.writeFileSync(path.join(output,'static-navigation.js'),navigation);
 // Version the finished script, including every generated image source.
 const navVersion=crypto.createHash('sha256').update(navigation).digest('hex').slice(0,16);
 for(const file of files){const $=load(fs.readFileSync(file,'utf8'));$('script[src]').each((i,e)=>{const el=$(e);if(el.attr('src').split('?')[0]==='static-navigation.js')el.attr('src','static-navigation.js?v='+navVersion);});fs.writeFileSync(file,$.html());$.close();}
 fs.writeFileSync(path.join(output,'image-provenance.json'),JSON.stringify(imageMap));
 fs.writeFileSync(path.join(output,'site-quality.css'),'#footprint-reference{scroll-margin-top:110px} .audit-resource-archive{padding:clamp(22px,4vw,48px)} .audit-resource-archive ul{display:grid;gap:12px;padding-left:20px} .audit-resource-archive a{color:inherit;text-underline-offset:4px} .audit-inquiry-note{grid-column:1/-1;font-size:.9rem;line-height:1.5} img[role="button"]{cursor:zoom-in} img[role="button"]:focus-visible{outline:3px solid #3c5853;outline-offset:4px}');
 const sitemap=path.join(output,'sitemap.xml');fs.writeFileSync(sitemap,fs.readFileSync(sitemap,'utf8').replace(/\s*<url><loc>https:\/\/stiltzofflorida\.com\/blog\/<\/loc><\/url>/,''));
 fs.writeFileSync(path.join(output,'_headers'),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n');
 await verifySite(output);
 console.log(JSON.stringify({optimizedImages:Object.keys(imageMap).length,originalBytes,defaultDerivativeBytes:fallbackBytes}));
}
export async function verifySite(output){
 const sharp=require('sharp');const titles=new Set(),descriptions=new Set(),docs=new Map();
 const navVersion=crypto.createHash('sha256').update(fs.readFileSync(path.join(output,'static-navigation.js'))).digest('hex').slice(0,16);
 for(const f of walk(output).filter(f=>f.endsWith('index.html'))){const $=load(fs.readFileSync(f,'utf8'));const route='/'+path.relative(output,f).replaceAll(path.sep,'/').replace(/index\.html$/,'');docs.set(route,$);if($('script[src="static-navigation.js?v='+navVersion+'"]').length!==1)throw Error('Stale navigation cache key '+route);const title=$('title').text(),description=$('meta[name="description"]').attr('content');if(titles.has(title)||descriptions.has(description))throw Error('Duplicate metadata '+route);titles.add(title);descriptions.add(description);if($('h1').length!==1||!$('meta[property="og:image"]').attr('content'))throw Error('Incomplete metadata '+route);}
 for(const [route,$] of docs){for(const e of $('a[href],img[src]').toArray()){const value=$(e).attr(e.localName==='a'?'href':'src');if(!value||/^(?:tel:|mailto:|data:|javascript:)/.test(value))continue;const u=new URL(value,origin+'/');if(u.origin!==origin)continue;let file=path.join(output,decodeURIComponent(u.pathname));if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');if(!fs.existsSync(file))throw Error('Missing local target '+route+' '+value);if(u.hash&&docs.has(u.pathname)){const id=decodeURIComponent(u.hash.slice(1));if(!docs.get(u.pathname)('[id],[name]').toArray().some(t=>t.getAttribute('id')===id||t.getAttribute('name')===id))throw Error('Broken section link '+route+' '+value);}}}
 for(const $ of docs.values())$.close();
 for(const f of walk(output).filter(f=>/\.(png|jpe?g|webp)$/i.test(f)))await sharp(f,{failOn:'warning'}).raw().toBuffer();
 console.log('PASS static production quality gate: metadata, local links, fragments and complete image decoding');
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname))await remediateSite(path.resolve(process.argv[2]||'_site'));
