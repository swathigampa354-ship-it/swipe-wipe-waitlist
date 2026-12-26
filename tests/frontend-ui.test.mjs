// Exercises the actual customer UI script against a real HTTP/SQLite server.
// Minimal DOM test double; this is not a graphical browser/layout check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import vm from 'node:vm';

test('Customer UI: signup, private referral, theme, demo, access, logout, duplicate and offline through live API',async t=>{
 const tmp=mkdtempSync(join(tmpdir(),'swipe-wipe-ui-'));
 const socket=createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const base='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),PUBLIC_URL:base,DB_PATH:join(tmp,'db.sqlite'),ADMIN_PASSWORD:'fixture-ui-password-12345678',APP_SECRET:'fixture-ui-secret-012345678901234567890123456',PRODUCTION:'0',DOUBLE_OPT_IN:'0'},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{if(server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}rmSync(tmp,{recursive:true,force:true})});
 await new Promise((resolve,reject)=>{let diagnostic='';server.stderr.on('data',x=>diagnostic+=x);server.stdout.on('data',x=>{if(x.toString().includes('listening'))resolve()});server.once('exit',c=>reject(Error('Server exited: '+c+' '+diagnostic)));setTimeout(()=>reject(Error('startup timeout')),5000).unref()});
 const ids=new Map(), changes=[];
 class Elem {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.handlers=new Map();this.style={setProperty:(k,v)=>this.style[k]=v};this.dataset={};this.attrs={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.className='';this.offsetHeight=500;this.classList={add:n=>{this.className+=' '+n},remove:n=>{this.className=this.className.split(' ').filter(x=>x!==n).join(' ')}};}
  append(...children){this.children.push(...children)}replaceChildren(...children){this.children=[...children];this.textContent=children.map(x=>x.textContent||'').join('')}
  addEventListener(name,fn){this.handlers.set(name,fn)}
  setAttribute(k,v){this.attrs[k]=v}removeAttribute(k){delete this.attrs[k]}
  getAttribute(k){return this.attrs[k]||null}focus(){}scrollIntoView(){}select(){}setSelectionRange(){}
  getBoundingClientRect(){return {top:0}}
  reportValidity(){return true}
  querySelector(){return this.children[0]}
  reset(){$('email').value='';$('name').value='';$('device').value='';$('consent').checked=false}
  async trigger(name,props={}){if(this.handlers.has(name))await this.handlers.get(name)({preventDefault(){},currentTarget:this,target:this,...props})}
 }
 const html=readFileSync('public/index.html','utf8');for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g)){assert(!ids.has(m[2]));ids.set(m[2],new Elem(m[1]));}
 const $=id=>{assert(ids.has(id),id+' missing');return ids.get(id)};
 for(const id of ['member-dashboard','access-form','referral-note'])$(id).hidden=true;
 $('access-form').append(new Elem('button'));
 const root=new Elem('html'), meta=new Elem('meta');
 const chapters=[0,1,2].map(n=>{const e=new Elem('button');e.dataset.scene=String(n);return e});
 const doc={getElementById:$,documentElement:root,createElement:tag=>new Elem(tag),createTextNode:text=>({textContent:text}),querySelector:s=>s.startsWith('meta')?meta:null,querySelectorAll:s=>s==='[data-scene]'?chapters:[],addEventListener(){}};
 let cookie='', copied='';
 async function request(path,options={}) {
  const response=await fetch(base+path,{...options,headers:{...options.headers,...(options.method==='POST'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})}});
  const set=response.headers.get('set-cookie');if(set)cookie=set.split(';')[0];changes.push([path,response.status]);return response;
 }
 const navigator={onLine:true,clipboard:{writeText:async x=>{copied=x}}};
 const window={location:{search:'?utm_source=fixture',origin:base,hash:'',pathname:'/'},matchMedia:()=>({matches:true}),addEventListener(){},scrollY:0};
 class Photo {set src(value){this.value=value;this.onerror?.();}}
 vm.runInNewContext(readFileSync('public/app.js','utf8'),{document:doc,window,location:window.location,navigator,fetch:request,URL,URLSearchParams,AbortController,Date,Number,String,Error,Math,Set,Map,Image:Photo,localStorage:{getItem:()=>null,setItem(){}},setTimeout,clearTimeout,console});
 const wait=async predicate=>{const deadline=Date.now()+3000;while(!predicate()){if(Date.now()>deadline)throw Error('UI did not reach expected state');await new Promise(r=>setTimeout(r,20))}};
 await wait(()=>changes.some(([p,s])=>p==='/api/me'&&s===401));
 assert.equal($('public-milestones').children.length,4);
 const oldTheme=root.dataset.theme;await $('theme-toggle').trigger('click');assert.notEqual(root.dataset.theme,oldTheme);
 const photo=$('demo-photo-label').textContent;await $('demo-keep').trigger('click');await wait(()=>$('demo-photo-label').textContent!==photo);assert.match($('demo-announcement').textContent,/Kept sample/);
 // A short drag and vertical scroll cancel; a deliberate horizontal swipe and
 // keyboard arrow commit exactly one new photo. Reduced-motion swaps still work.
 const deck=$('demo-deck');let beforePhoto=$('demo-photo-label').textContent;
 await deck.trigger('pointerdown',{clientX:100,clientY:100,pointerId:1,button:0,isPrimary:true});
 await deck.trigger('pointermove',{clientX:109,clientY:101,pointerId:1});
 await deck.trigger('pointerup',{clientX:109,clientY:101,pointerId:1});
 assert.equal($('demo-photo-label').textContent,beforePhoto);
 await deck.trigger('pointerdown',{clientX:100,clientY:100,pointerId:2,button:0,isPrimary:true});
 await deck.trigger('pointermove',{clientX:119,clientY:190,pointerId:2});
 await deck.trigger('pointerup',{clientX:119,clientY:190,pointerId:2});
 assert.equal($('demo-photo-label').textContent,beforePhoto);
 await deck.trigger('pointerdown',{clientX:100,clientY:100,pointerId:3,button:0,isPrimary:true});
 await deck.trigger('pointermove',{clientX:20,clientY:104,pointerId:3});
 await deck.trigger('pointerup',{clientX:20,clientY:104,pointerId:3});
 await wait(()=>$('demo-photo-label').textContent!==beforePhoto);
 assert.match($('demo-announcement').textContent,/Queued sample photo for review/);
 beforePhoto=$('demo-photo-label').textContent;
 await deck.trigger('keydown',{key:'ArrowRight'});
 await wait(()=>$('demo-photo-label').textContent!==beforePhoto);
 assert.match($('demo-announcement').textContent,/Kept sample/);

 await chapters[1].trigger('click');assert.equal($('cinema-title').textContent,'Choose what stays.');
 $('email').value='fixture-customer@example.test';$('name').value='Fixture';$('device').value='Android';$('consent').checked=true;
 navigator.onLine=false;await $('signup-form').trigger('submit');assert.match($('form-status').textContent,/offline/);navigator.onLine=true;
 await $('signup-form').trigger('submit');assert.equal($('member-dashboard').hidden,false);assert.match($('member-heading').textContent,/Fixture/);assert.equal($('member-rank').textContent,'#1');assert.equal($('member-device').textContent,'Android');assert.equal($('member-count').textContent,'0');assert.match($('ref-link').value,/\/join\?ref=/);assert.equal($('share-links').children.length,5);assert.match($('form-status').textContent,/development environment/);
 await $('copy-link').trigger('click');assert.equal(copied,$('ref-link').value);
 await $('signout').trigger('click');assert.equal($('member-dashboard').hidden,true);assert.match($('form-status').textContent,/Signed out/);
 $('email').value='fixture-customer@example.test';$('name').value='Fixture';$('device').value='Android';$('consent').checked=true;
 await $('signup-form').trigger('submit');assert.equal($('member-dashboard').hidden,true);assert.match($('form-status').textContent,/request was received/i);assert(changes.some(([p,s])=>p==='/api/signup'&&s===202));
 await $('access-toggle').trigger('click');assert.equal($('access-form').hidden,false);await $('access-form').trigger('submit');assert.match($('access-status').textContent,/queued/i);
});
