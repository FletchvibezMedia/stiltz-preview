/** Direct website inquiry delivery. Recipient is fixed to Heather; never corporate.
 * Deploy with workers/wrangler.jsonc after configuring Cloudflare Email Sending
 * for forms.stiltzofflorida.com and verifying the destination if required by the plan.
 */
const ORIGINS = new Set(['https://stiltzofflorida.com', 'https://www.stiltzofflorida.com']);
const RECIPIENT = 'heather@stiltzfl.com';
const SENDER = 'inquiries@forms.stiltzofflorida.com';
const recentRequests = new Map();
const MAX_BODY = 16000;

function headers(origin) {
  const h = new Headers({ 'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept' });
  if (ORIGINS.has(origin)) h.set('Access-Control-Allow-Origin', origin);
  return h;
}
function json(body, status, origin) {
  const h = headers(origin);h.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers:h });
}
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0,limit) : '';
const escape = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function answer(request, body, status, origin) {
  if ((request.headers.get('Content-Type') || '').includes('application/json')) return json(body,status,origin);
  const h=headers(origin);h.set('Content-Type','text/html; charset=utf-8');
  const title=body.ok?'Thank you — your request has been sent.':'We could not send your request.';
  const copy=body.ok?'Our Stiltz of Florida team will contact you soon.':body.error;
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title><style>body{font:18px/1.5 Arial,sans-serif;color:#383d3f;background:#f3ddc5;padding:32px}main{max-width:650px;margin:8vh auto;padding:32px;border-radius:24px;background:#fff}a{color:#383d3f}</style></head><body><main><h1>'+escape(title)+'</h1><p>'+escape(copy)+'</p><p><a href="/contact-us/">Return to Stiltz of Florida</a></p><p><a href="tel:8773613381">877-361-3381</a></p></main></body></html>',{status,headers:h});
}

export default {
  async fetch(request, env) {
    const origin=request.headers.get('Origin')||'';
    if (request.method==='GET') return json({ok:true,service:'stiltz-form-handler',configured:typeof env.EMAIL?.send==='function',turnstileConfigured:!!env.TURNSTILE_SECRET},200,origin);
    if (!ORIGINS.has(origin)) return json({ok:false,error:'Origin not allowed'},403,origin);
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers:headers(origin)});
    if (request.method!=='POST') return json({ok:false,error:'Method not allowed'},405,origin);
    if (Number(request.headers.get('Content-Length'))>MAX_BODY) return answer(request,{ok:false,error:'Your request is too long.'},413,origin);
    const type=request.headers.get('Content-Type')||'';
    if (!type.includes('application/json')&&!type.includes('application/x-www-form-urlencoded')&&!type.includes('multipart/form-data')) return json({ok:false,error:'Unsupported form format'},415,origin);
    let payload;
    try {
      const text=await request.text();if(text.length>MAX_BODY) return answer(request,{ok:false,error:'Your request is too long.'},413,origin);
      if(type.includes('application/json'))payload=JSON.parse(text);
      else if(type.includes('application/x-www-form-urlencoded'))payload=Object.fromEntries(new URLSearchParams(text));
      else payload=Object.fromEntries(await new Response(text,{headers:{'Content-Type':type}}).formData());
      if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Invalid payload');
    }catch{return answer(request,{ok:false,error:'Please check your details and try again.'},400,origin);}
    if(clean(payload.website,200))return answer(request,{ok:true},200,origin);
    const name=clean(payload.name,160).replace(/[\r\n]+/g,' '),email=clean(payload.email,254).toLowerCase();
    const phone=clean(payload.phone,80),address=clean(payload.address,500),message=clean(payload.message,4000);
    const city=clean(payload.city,120).replace(/[\r\n]+/g,' '),state=clean(payload.state,40);
    if(!city||!['FL','Florida'].includes(state))return answer(request,{ok:false,error:'Please provide your city and select Florida as your state.'},400,origin);
    if(!name||!phone||!address||!message||!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return answer(request,{ok:false,error:'Please provide your name, phone, valid email, home address and message.'},400,origin);
    const now=Date.now(),ip=request.headers.get('CF-Connecting-IP');
    if(ip){
      if(recentRequests.size>5000)for(const [key,value] of recentRequests)if(now-value.start>60000)recentRequests.delete(key);
      const rate=recentRequests.get(ip);
      if(rate&&now-rate.start<60000){if(rate.count>=5)return answer(request,{ok:false,error:'Please wait a minute before trying again.'},429,origin);rate.count++;}
      else recentRequests.set(ip,{start:now,count:1});
    }
    if(!env.TURNSTILE_SECRET || typeof env.EMAIL?.send!=='function')return answer(request,{ok:false,error:'Delivery is temporarily unavailable. Please call 877-361-3381.'},503,origin);
    const token=payload['cf-turnstile-response'];
    if(typeof token!=='string'||!token.trim()||token.length>2048)return answer(request,{ok:false,error:'Please complete the security check and try again.'},400,origin);
    try {
      const verification=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({secret:env.TURNSTILE_SECRET,response:token,...(ip?{remoteip:ip}:{})}),
        signal:AbortSignal.timeout(8000)
      });
      if(!verification.ok)throw new Error('Verification unavailable');
      const result=await verification.json();
      if(result.success!==true||!['stiltzofflorida.com','www.stiltzofflorida.com'].includes(result.hostname)||result.action!=='consultation')
        return answer(request,{ok:false,error:'The security check expired or was not accepted. Please try again.'},400,origin);
    }catch{return answer(request,{ok:false,error:'The security check is temporarily unavailable. Please try again or call 877-361-3381.'},503,origin);}
    const model=clean(payload.model,160),timeline=clean(payload.timeline,160);
    const lines=['New Stiltz of Florida consultation request','', 'Name: '+name,'Email: '+email,'Phone: '+phone,'Home address: '+address,'City: '+city,'State: Florida',
      model?'Interested in: '+model:'',timeline?'Ideal timeline: '+timeline:'','', 'Message:',message].filter((line,index)=>line||index===1);
    try {
      const result=await env.EMAIL.send({to:RECIPIENT,from:{email:SENDER,name:'Stiltz of Florida Website'},replyTo:{email,name},
        subject:'New consultation request — '+name,text:lines.join('\n'),html:lines.map(line=>'<p>'+escape(line)+'</p>').join('')});
      if(!result?.messageId)throw new Error('No delivery acceptance ID');
      return answer(request,{ok:true},200,origin);
    }catch(error){console.error('Consultation delivery failed',error?.code||'EMAIL_SEND_FAILED');return answer(request,{ok:false,error:'Your request could not be sent. Please try again or call 877-361-3381.'},502,origin);}
  },
};
