const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'_site');
const server=http.createServer((req,res)=>{let name=new URL(req.url,'http://localhost').pathname;if(name.endsWith('/'))name+='index.html';const file=path.join(root,decodeURIComponent(name));if(!file.startsWith(root+'/')||!fs.existsSync(file)){res.writeHead(404).end();return;}res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});const reports=[];fs.mkdirSync('layout-checks/testimonials',{recursive:true});
 try{
  for(const width of [390,1440]){
   const page=await browser.newPage({viewport:{width,height:1000}});await page.clock.install();await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'load'});
   const carousel=page.locator('[data-testimonial-carousel]'),slides=carousel.locator('.home-testimonial-slide'),current=()=>carousel.locator('.home-testimonial-slide[aria-hidden="false"]');
   assert.equal(await carousel.count(),1);assert.equal(await slides.count(),9);assert((await current().innerText()).includes('Captain Rob Reul #103'));
   await carousel.scrollIntoViewIfNeeded();await page.mouse.move(0,0);await page.waitForTimeout(100);await page.clock.fastForward(8100);assert((await current().innerText()).includes('L.G.'),'Visible carousel should rotate automatically');
   await carousel.getByRole('button',{name:'Pause rotation',exact:true}).click();const paused=await current().innerText();await page.mouse.move(0,0);await page.clock.fastForward(16000);assert.equal(await current().innerText(),paused);
   const previous=carousel.getByRole('button',{name:'Previous testimonial'}),next=carousel.getByRole('button',{name:'Next testimonial'});
   await previous.click();assert((await current().innerText()).includes('Captain Rob Reul #103'));await previous.click();assert((await current().innerText()).includes('Gary Gotthelf'));await next.click();assert((await current().innerText()).includes('Captain Rob Reul #103'));
   await next.focus();await page.keyboard.press('ArrowRight');assert((await current().innerText()).includes('L.G.'));await page.keyboard.press('ArrowLeft');assert((await current().innerText()).includes('Captain Rob Reul #103'));
   const stage=carousel.locator('.home-testimonials-stage');await stage.dispatchEvent('pointerdown',{pointerType:'touch',clientX:250,clientY:100});await stage.dispatchEvent('pointerup',{pointerType:'touch',clientX:100,clientY:105});assert((await current().innerText()).includes('L.G.'));
   await previous.click();const firstHeight=await carousel.evaluate(e=>e.getBoundingClientRect().height);await next.click();assert(Math.abs(firstHeight-await carousel.evaluate(e=>e.getBoundingClientRect().height))<2,'Rotation should not shift the page');
   const colors=await current().locator('blockquote').evaluate(e=>({color:getComputedStyle(e).color,background:getComputedStyle(e.closest('.home-testimonials-panel')).backgroundColor}));assert.equal(colors.color,'rgb(255, 255, 255)');assert.equal(colors.background,'rgb(56, 61, 63)');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await carousel.screenshot({path:`layout-checks/testimonials/home-${width}.png`});
   await previous.click();await current().getByRole('link',{name:'Read Captain Rob’s full letter'}).click();assert(page.url().endsWith('/testimonials/#captain-rob-reul'));const letter=page.locator('#captain-rob-reul');assert((await letter.innerText()).includes('Shawn and Allen'));assert((await letter.innerText()).includes('I am truly humbled'));assert.equal(await page.locator('.testimonial-story').count(),9);await letter.screenshot({path:`layout-checks/testimonials/letter-${width}.png`});reports.push({width,slides:9,autoRotate:true,pause:true,arrows:true,keyboard:true,swipe:true,stableHeight:true,fullLetter:true});await page.close();
  }
  const page=await browser.newPage({reducedMotion:'reduce'});await page.clock.install();await page.goto(`http://127.0.0.1:${server.address().port}/`);const carousel=page.locator('[data-testimonial-carousel]');await carousel.scrollIntoViewIfNeeded();await page.mouse.move(0,0);await page.clock.fastForward(20000);assert((await carousel.locator('.home-testimonial-slide[aria-hidden="false"]').innerText()).includes('Captain Rob'));assert(await carousel.getByRole('button',{name:'Start rotation'}).isVisible());await page.close();
  fs.writeFileSync('layout-checks/testimonials/report.json',JSON.stringify(reports,null,2));console.log('PASS testimonial carousel',JSON.stringify(reports),'reduced motion respected');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
