import {JSDOM,VirtualConsole} from 'jsdom';
// Small DOM helper for the static export. Scripts and external resources never run.
export function load(html){
 const dom=new JSDOM(html,{virtualConsole:new VirtualConsole()}),doc=dom.window.document;
 const wrap=nodes=>{
  const api={length:nodes.length,toArray:()=>nodes,
   text(value){if(arguments.length===0)return nodes.map(n=>n.textContent).join('');nodes.forEach(n=>n.textContent=value);return api;},
   attr(name,value){if(arguments.length===1)return nodes[0]?.getAttribute(name)??undefined;nodes.forEach(n=>n.setAttribute(name,String(value)));return api;},
   removeAttr(name){nodes.forEach(n=>n.removeAttribute(name));return api;},
   each(fn){nodes.forEach((n,i)=>fn(i,n));return api;},
   filter(fn){return wrap(nodes.filter((n,i)=>fn(i,n)));},
   first(){return wrap(nodes.slice(0,1));},
   find(selector){return wrap(nodes.flatMap(n=>[...n.querySelectorAll(selector)]));},
   closest(selector){return wrap([...new Set(nodes.map(n=>n.closest(selector)).filter(Boolean))]);},
   append(child){for(const n of nodes){if(typeof child==='string')n.insertAdjacentHTML('beforeend',child);else for(const c of child.toArray())n.append(c);}return api;},
   appendTo(selector){$(selector).append(api);return api;}
  };return api;
 };
 function $(input){if(typeof input!=='string')return wrap(input?[input]:[]);if(input.startsWith('<')){const t=doc.createElement('template');t.innerHTML=input;return wrap([...t.content.children]);}return wrap([...doc.querySelectorAll(input)]);}
 $.html=()=>dom.serialize();$.close=()=>dom.window.close();return $;
}
