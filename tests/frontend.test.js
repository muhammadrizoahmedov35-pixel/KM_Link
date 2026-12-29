'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];

function boot(fetchImpl){
 const nodes=new Map();
 let clipboard='';
 function el(id){
  if(!nodes.has(id))nodes.set(id,{
   value:'',textContent:'',hidden:true,disabled:false,attrs:{},handlers:{},
   addEventListener(name,fn){this.handlers[name]=fn},
   setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},focus(){this.focused=true}
  });
  return nodes.get(id);
 }
 const context={document:{getElementById:el},window:{isSecureContext:true},
 navigator:{clipboard:{async writeText(value){clipboard=value}}},location:{origin:'https://km-link.example'},URL,AbortController,
 fetch:fetchImpl,setTimeout:()=>1,clearTimeout:()=>{}};
 vm.runInNewContext(source,context);
 return {el,getClipboard:()=>clipboard,async submit(value){el('longUrl').value=value;await el('linkForm').handlers.submit({preventDefault(){}})}};
}
test('frontend shows short link and copy button copies exact URL',async()=>{
 const b=boot(async(url,opts)=>{
  assert.equal(url,'/api/create');assert.equal(opts.method,'POST');
  assert.equal(JSON.parse(opts.body).url,'https://example.com/abc');
  return {ok:true,async json(){return {code:'KML123',path:'/KML123'}}};
 });
 await b.submit('https://example.com/abc');
 assert.equal(b.el('output').hidden,false);assert.equal(b.el('shortUrl').href,'https://km-link.example/KML123');
 await b.el('copyBtn').handlers.click();
 assert.equal(b.getClipboard(),'https://km-link.example/KML123');
 assert.match(b.el('copyBtn').textContent,/Nusxalandi/);
});
test('frontend rejects invalid domains and handles server errors without showing false result',async()=>{
 let called=0;const b=boot(async()=>{called++;return {ok:false,async json(){return {error:'Server xatoligi'}}}});
 await b.submit('javascript:alert(1)');assert.equal(called,0);assert.equal(b.el('longUrl').attrs['aria-invalid'],'true');
 await b.submit('https://example.com');assert.equal(called,1);assert.equal(b.el('output').hidden,true);assert.equal(b.el('status').textContent,'Server xatoligi');assert.equal(b.el('submitBtn').disabled,false);
});

test('portal animation follows real API state and clears stale results on edits',async()=>{
 let resolve;
 const pending=new Promise(r=>{resolve=r});
 const b=boot(()=>pending);
 assert.equal(b.el('portalArt').attrs['data-phase'],'idle');
 const submitted=b.submit('https://example.com/abc');
 assert.equal(b.el('portalArt').attrs['data-phase'],'busy');
 assert.equal(b.el('output').hidden,true);
 resolve({ok:true,async json(){return {code:'Km8A2z'}}});
 await submitted;
 assert.equal(b.el('portalArt').attrs['data-phase'],'success');
 assert.equal(b.el('portalCode').textContent,'/Km8A2z');
 assert.equal(b.el('output').hidden,false);
 b.el('longUrl').value='https://example.org';
 b.el('longUrl').handlers.input();
 assert.equal(b.el('portalArt').attrs['data-phase'],'idle');
 assert.equal(b.el('output').hidden,true);
});
