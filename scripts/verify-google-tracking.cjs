const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'_site');
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const pages=files(root).filter(f=>f.endsWith('.html'));
for(const file of pages){
 const html=fs.readFileSync(file,'utf8'),head=html.match(/<head(?:\s[^>]*)?>([\s\S]*?)<\/head>/i)?.[1];
 assert(head,'Missing head: '+file);
 assert.equal((head.match(/GTM-K5QSJ98J/g)||[]).length,1,'Missing/duplicate GTM: '+file);
 assert(!html.slice(html.indexOf('</head>')).includes('GTM-K5QSJ98J'),'Tracking outside head: '+file);
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const report={htmlPages:pages.length,container:'GTM-K5QSJ98J',production:[]};
 try{
  for(const host of ['127.0.0.1','stiltzofflorida.com','www.stiltzofflorida.com']){
   const page=await browser.newPage();const requests=[];const events=[];
   await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.hostname===host){
     let file=path.join(root,decodeURIComponent(url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname));
     if(!file.startsWith(root+'/')||!fs.existsSync(file)){await route.fulfill({status:404,body:''});return;}
     const type={'.html':'text/html','.css':'text/css','.js':'application/javascript','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'}[path.extname(file)]||'application/octet-stream';
     await route.fulfill({path:file,contentType:type});return;
    }
    if(/(^|\.)google-analytics\.com$/.test(url.hostname)){
     const payload=request.postData()||'';
     const params=new URLSearchParams(url.search);
     const body=new URLSearchParams(payload);
     const event=params.get('en')||body.get('en'),property=params.get('tid')||body.get('tid');
     if(event==='page_view'&&property?.startsWith('G-'))events.push({event,property});
     // Observe the request, but never send automated-test visits into Analytics.
     await route.fulfill({status:204,body:''});return;
    }
    await route.continue();
   });
   page.on('request',r=>{if(r.url().includes('googletagmanager.com/gtm.js'))requests.push(r.url());});
   await page.goto('https://'+host+'/',{waitUntil:'load'});
   if(host==='127.0.0.1'){
    assert.equal(requests.length,0,'Local tests must not request GTM');
   }else{
    const end=Date.now()+20000;while(!events.length&&Date.now()<end)await new Promise(r=>setTimeout(r,100));
    assert.equal(requests.filter(u=>new URL(u).searchParams.get('id')==='GTM-K5QSJ98J').length,1,'Production container did not load once: '+host);
    assert(events.length>0,'Published container did not generate a GA4 page_view: '+host);
    report.production.push({host,containerLoads:requests.length,pageView:events[0],testHitsBlocked:true});
   }
   await page.close();
  }
 }finally{await browser.close();}
 fs.mkdirSync('layout-checks',{recursive:true});fs.writeFileSync('layout-checks/google-tracking.json',JSON.stringify(report,null,2));
 console.log('PASS Google tracking:',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1;});
