const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'_site');
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 let file=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(req.url.split('?')[0].endsWith('/'))file=path.join(file,'index.html');
 if(!file.startsWith(root+'/')||!fs.existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
async function workerChecks(){
 const code=fs.readFileSync('workers/stiltz-form-handler.js','utf8');const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
 const payload={name:'Website QA',email:'qa@example.com',phone:'555-010-0199',address:'Test address — not a customer lead',message:'Automated mock delivery only',model:'Duo Alta',timeline:'Just researching',to:'wrong@example.com'};
 const req=(data=payload,origin='https://stiltzofflorida.com')=>new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const sent=[];const env={EMAIL:{send:async m=>{sent.push(m);return {messageId:'mock-accepted'};}}};
 assert.equal((await worker.fetch(req(),env)).status,200);assert.equal(sent.length,1);assert.equal(sent[0].to,'heather@stiltzfl.com');assert.equal(sent[0].replyTo.email,'qa@example.com');assert(sent[0].text.includes(payload.address));
 assert.equal((await worker.fetch(req({...payload,email:'bad'}),env)).status,400);
 assert.equal((await worker.fetch(req(payload,'https://untrusted.example'),env)).status,403);
 assert.equal((await worker.fetch(req({...payload,website:'spam'}),env)).status,200);assert.equal(sent.length,1);
 assert.equal((await worker.fetch(req(),{})).status,503);
 assert.equal((await worker.fetch(req(),{EMAIL:{send:async()=>{throw new Error('mock failure');}}})).status,502);
 assert.equal((await worker.fetch(req(),{EMAIL:{send:async()=>({})}})).status,502);
 assert.equal((await worker.fetch(new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:'https://stiltzofflorida.com','Content-Type':'application/json'},body:'['}),env)).status,400);
 const native=new Request('https://stiltzofflorida.com/api/consultation',{method:'POST',headers:{Origin:'https://stiltzofflorida.com','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(payload)});
 const response=await worker.fetch(native,env);assert.equal(response.status,200);assert((await response.text()).includes('your request has been sent'));
}
(async()=>{
 await workerChecks();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});fs.mkdirSync('layout-checks/forms',{recursive:true});const reports=[];
 try{
  for(const width of [390,1440])for(const route of ['contact-us','request-consultation']){
   const page=await browser.newPage({viewport:{width,height:1000}});const payloads=[];let mode='success';
   await page.route('**/api/consultation',async intercepted=>{payloads.push(intercepted.request().postDataJSON());if(mode==='success'){await new Promise(r=>setTimeout(r,150));await intercepted.fulfill({status:200,contentType:'application/json',body:'{"ok":true}'});}else if(mode==='rejected'){await intercepted.fulfill({status:502,contentType:'application/json',body:'{"ok":false}'});}else await intercepted.abort();});
   const url='http://127.0.0.1:'+server.address().port+'/'+route+'/';await page.goto(url,{waitUntil:'load'});
   const form=page.locator('form[data-consultation-form]'),button=form.getByRole('button',{name:'Submit',exact:true});assert.equal(await form.count(),1);assert(await button.isVisible());
   assert(!await form.evaluate(f=>f.dataset.rescueDeliveryReady==='mailto-heather'));
   await button.click();assert.equal(payloads.length,0,'Invalid form must not submit');
   const fill=async()=>{await form.locator('[name="name"]').fill('Website QA');await form.locator('[name="phone"]').fill('555-010-0199');await form.locator('[name="email"]').fill('qa@example.com');await form.locator('[name="address"]').fill('Test address — mock only');await form.locator('[name="message"]').fill('Automated mock delivery only');await form.locator('[name="model"]').selectOption({label:'Duo Alta'});await form.locator('[name="timeline"]').selectOption({label:'Just researching'});};
   await fill();await button.click();await form.locator('[data-state="success"]').waitFor();assert.equal(page.url(),url);assert.equal(payloads.length,1);assert.equal(payloads[0].name,'Website QA');assert.equal(payloads[0].sourcePage,'/'+route+'/');assert.equal(await form.locator('[name="email"]').inputValue(),'');
   await form.screenshot({path:'layout-checks/forms/'+route+'-'+width+'-success.png'});
   mode='rejected';await fill();await button.click();await form.locator('[data-state="error"]').waitFor();assert.equal(await form.locator('[name="email"]').inputValue(),'qa@example.com');assert(await button.isEnabled());assert.equal(page.url(),url);
   mode='network';await button.click();await form.locator('[data-state="error"]').waitFor();assert.equal(await form.locator('[name="message"]').inputValue(),'Automated mock delivery only');assert(await button.isEnabled());
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);reports.push({route,width,success:true,errorPreservesInput:true,networkError:true,noMailto:true});await page.close();
  }
 }finally{await browser.close();server.close();}
 fs.writeFileSync('layout-checks/forms/report.json',JSON.stringify(reports,null,2));console.log('PASS consultation forms:',JSON.stringify(reports));
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
