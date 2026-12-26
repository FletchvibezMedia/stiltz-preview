const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'_site');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 let file=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(req.url.split('?')[0].endsWith('/'))file=path.join(file,'index.html');
 if(!file.startsWith(root+'/')||!fs.existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function workerChecks(){
 const code=fs.readFileSync('workers/stiltz-form-handler.js','utf8');const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
 const realFetch=global.fetch;let verification={success:true,hostname:'stiltzofflorida.com',action:'consultation'},verificationMode='ok';
 global.fetch=async(url,options)=>{assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');const body=JSON.parse(options.body);assert.equal(body.secret,'mock-secret');assert.equal(body.response,'mock-token');if(verificationMode==='error')throw new Error('mock outage');return new Response(JSON.stringify(verification),{status:200,headers:{'Content-Type':'application/json'}});};
 const payload={'cf-turnstile-response':'mock-token',name:'Website QA',email:'qa@example.com',phone:'555-010-0199',address:'Test address — not a customer lead',city:'Orlando',state:'Florida',message:'Automated mock delivery only',model:'Duo Alta',timeline:'Just researching',to:'wrong@example.com'};
 const req=(data=payload,origin='https://stiltzofflorida.com')=>new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const sent=[];const env={TURNSTILE_SECRET:'mock-secret',EMAIL:{send:async m=>{sent.push(m);return {messageId:'mock-accepted'};}}};
 assert.equal((await worker.fetch(req(),env)).status,200);assert.equal(sent.length,1);assert.equal(sent[0].to,'heather@stiltzfl.com');assert.equal(sent[0].replyTo.email,'qa@example.com');assert(sent[0].text.includes(payload.address));
 assert(sent[0].text.includes('City: Orlando'));assert(sent[0].text.includes('State: Florida'));
 for(const city of ['', '   ', undefined])assert.equal((await worker.fetch(req({...payload,city}),env)).status,400);
 assert.equal((await worker.fetch(req({...payload,state:'Georgia'}),env)).status,400);
 assert.equal((await worker.fetch(req({...payload,email:'bad'}),env)).status,400);
 assert.equal((await worker.fetch(req(payload,'https://untrusted.example'),env)).status,403);
 assert.equal((await worker.fetch(req({...payload,website:'spam'}),env)).status,200);assert.equal(sent.length,1);
 assert.equal((await worker.fetch(req(),{})).status,503);
 assert.equal((await worker.fetch(req(),{TURNSTILE_SECRET:'mock-secret',EMAIL:{send:async()=>{throw new Error('mock failure');}}})).status,502);
 assert.equal((await worker.fetch(req(),{TURNSTILE_SECRET:'mock-secret',EMAIL:{send:async()=>({})}})).status,502);
 assert.equal((await worker.fetch(new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:'https://stiltzofflorida.com','Content-Type':'application/json'},body:'['}),env)).status,400);
 const before=sent.length;
 assert.equal((await worker.fetch(req({...payload,'cf-turnstile-response':''}),env)).status,400);
 assert.equal((await worker.fetch(req({...payload,'cf-turnstile-response':'x'.repeat(2049)}),env)).status,400);
 assert.equal((await worker.fetch(req(),{EMAIL:env.EMAIL})).status,503);
 for(const rejected of [{success:false},{success:true,hostname:'untrusted.example',action:'consultation'},{success:true,hostname:'stiltzofflorida.com',action:'other'}]){verification=rejected;assert.equal((await worker.fetch(req(),env)).status,400);}
 verificationMode='error';assert.equal((await worker.fetch(req(),env)).status,503);verificationMode='ok';
 assert.equal(sent.length,before,'Rejected checks must never send email');
 verification={success:true,hostname:'www.stiltzofflorida.com',action:'consultation'};
 const native=new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:'https://stiltzofflorida.com','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(payload)});
 const response=await worker.fetch(native,env);assert.equal(response.status,200);assert((await response.text()).includes('your request has been sent'));global.fetch=realFetch;
}
(async()=>{
 await workerChecks();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});fs.mkdirSync('layout-checks/forms',{recursive:true});const reports=[];
 try{
  for(const width of [390,1440])for(const route of ['contact-us','request-consultation']){
   const page=await browser.newPage({viewport:{width,height:1000}});const payloads=[];let mode='success';
   await page.route('**/api/consultation',async intercepted=>{payloads.push(intercepted.request().postDataJSON());if(mode==='success'){await new Promise(r=>setTimeout(r,150));await intercepted.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});}else if(mode==='rejected'){await intercepted.fulfill({status:502,contentType:'application/json',body:'{"ok":false}'});}else await intercepted.abort();});
   await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',r=>r.fulfill({contentType:'application/javascript',body:`window.turnstile={render(el,opts){window.mockTurnstileOptions=opts;const input=document.createElement('input');input.type='hidden';input.name='cf-turnstile-response';input.value='mock-token';el.append(input);return 'mock-widget';},reset(){window.mockResetCount=(window.mockResetCount||0)+1;document.querySelector('[name="cf-turnstile-response"]').value='mock-token';}};`}));
   const url='http://127.0.0.1:'+server.address().port+'/'+route+'/';await page.goto(url,{waitUntil:'load'});
   const form=page.locator('form[data-consultation-form]'),button=form.getByRole('button',{name:'Submit',exact:true});assert.equal(await form.count(),1);assert(await button.isVisible());
   assert(!await form.evaluate(f=>f.dataset.rescueDeliveryReady==='mailto-heather'));
   await button.click();assert.equal(payloads.length,0,'Invalid form must not submit');
   const fill=async()=>{await form.locator('[name="name"]').fill('Website QA');await form.locator('[name="phone"]').fill('555-010-0199');await form.locator('[name="email"]').fill('qa@example.com');await form.locator('[name="address"]').fill('Test address — mock only');await form.locator('[name="city"]').fill('Orlando');await form.locator('[name="message"]').fill('Automated mock delivery only');await form.locator('[name="model"]').selectOption({label:'Duo Alta'});await form.locator('[name="timeline"]').selectOption({label:'Just researching'});};
   await form.locator('[name="cf-turnstile-response"]').waitFor({state:'attached'});
   assert.equal(await page.evaluate(()=>window.mockTurnstileOptions.action),'consultation');
   await fill();await form.locator('[name="city"]').fill('');await button.click();assert.equal(payloads.length,0,'Missing city must block submission');await form.locator('[name="city"]').fill('Orlando');assert.equal(await form.locator('[name="state"]').inputValue(),'Florida');await form.locator('[name="cf-turnstile-response"]').evaluate(e=>e.value='');await button.click();await form.locator('[data-state="error"]').waitFor();assert.equal(payloads.length,0);assert.equal(await form.locator('[name="email"]').inputValue(),'qa@example.com');
   await page.evaluate(()=>window.turnstile.reset());await button.click();await form.locator('[data-state="success"]').waitFor();assert.equal(page.url(),url);assert.equal(payloads.length,1);assert.equal(payloads[0].name,'Website QA');assert.equal(payloads[0].city,'Orlando');assert.equal(payloads[0].state,'Florida');assert.equal(payloads[0]['cf-turnstile-response'],'mock-token');assert.equal(payloads[0].sourcePage,'/'+route+'/');assert.equal(await form.locator('[name="email"]').inputValue(),'');
   await form.screenshot({path:'layout-checks/forms/'+route+'-'+width+'-success.png'});
   mode='rejected';await fill();await button.click();await form.locator('[data-state="error"]').waitFor();assert.equal(await form.locator('[name="email"]').inputValue(),'qa@example.com');assert(await button.isEnabled());assert.equal(page.url(),url);
   mode='network';await button.click();await form.locator('[data-state="error"]').waitFor();assert.equal(await form.locator('[name="message"]').inputValue(),'Automated mock delivery only');assert(await button.isEnabled());
   assert((await page.evaluate(()=>window.mockResetCount))>=4);const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);reports.push({route,width,success:true,errorPreservesInput:true,networkError:true,noMailto:true});await page.close();
  }
 }finally{await browser.close();server.close();}
 fs.writeFileSync('layout-checks/forms/report.json',JSON.stringify(reports,null,2));console.log('PASS consultation forms:',JSON.stringify(reports));
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
