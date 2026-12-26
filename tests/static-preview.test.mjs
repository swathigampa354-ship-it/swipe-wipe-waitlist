// Static deployment contract: actual generated preview served beneath a
// project GitHub Pages-style subdirectory, plus a JS event regression harness.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, join, dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const build=spawnSync(process.execPath,[join(root,'scripts/build-preview.mjs')],{cwd:root,encoding:'utf8'});
assert.equal(build.status,0,build.stderr||build.stdout);
const output=join(root,'preview');
const html=readFileSync(join(output,'index.html'),'utf8');
const js=readFileSync(join(output,'app.js'),'utf8');
const prefix='/swipe-wipe-waitlist/';
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};

function localRefs(markup) {
 return [...markup.matchAll(/\b(?:href|src|poster)="([^"]+)"/g)].map(m=>m[1])
   .filter(ref=>!ref.startsWith('#')&&!/^[a-z]+:/i.test(ref)&&!ref.startsWith('//'));
}
test('Static preview serves customer assets, draft legal links and relative file:// paths under GitHub Pages project prefix',async t=>{
 const requests=[];
 const server=createServer((req,res)=>{
  requests.push(req.url);
  if(!req.url.startsWith(prefix)){res.writeHead(404);res.end();return;}
  const sub=req.url.slice(prefix.length).split('?')[0]||'index.html';
  const file=resolve(output,sub);
  if(!file.startsWith(output+'/')||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'content-type':mime[extname(file)]||'text/plain'});res.end(readFileSync(file));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port+prefix;
 const response=await fetch(base);
 assert.equal(response.status,200);
 assert.equal(await response.text(),html);
 for(const ref of new Set([...localRefs(html),...localRefs(readFileSync(join(output,'privacy.html'),'utf8')),...localRefs(readFileSync(join(output,'terms.html'),'utf8'))])){
  assert(!ref.startsWith('/'),'absolute URL breaks GitHub Pages subpaths: '+ref);
  const url=new URL(ref,base);
  assert(url.pathname.startsWith(prefix));
  assert.equal((await fetch(url)).status,200,'missing asset '+ref);
  const disk=new URL(ref,pathToFileURL(join(output,'index.html')));
  assert(existsSync(fileURLToPath(disk)),'file:// path missing '+ref);
 }
 // Dynamic image sources must be relative and present, even where the
 // script constructs a filename at runtime.
 for(const m of js.matchAll(/["'](\.\/assets\/[^"']+\.(?:webp|svg|png))["']/g))assert(existsSync(join(output,m[1])),m[1]);
 assert(!/["']\/assets\//.test(js),'root-relative runtime asset');
 for(const f of readdirSync(join(output,'assets')))assert.equal((await fetch(base+'assets/'+f)).status,200);
 assert.equal((await fetch(base+'admin.html')).status,404);
 assert.equal((await fetch(base+'api/config')).status,404);
 assert(!requests.some(path=>/^\/assets\//.test(path)));
 for(const legal of ['privacy.html','terms.html']) {
   const text=await (await fetch(base+legal)).text();
   assert.match(text,/DRAFT · NOT AN EFFECTIVE LEGAL POLICY/);
   assert.match(text,/No live signup/);
 }
 assert.match(html,/data-preview="true"/);
 assert.match(html,/connect-src 'none'; form-action 'none'/);
 assert.match(html,/name="robots" content="noindex,nofollow"/);
 assert.match(html,/does not collect your email/);
 assert(!/href="[^"]*admin/i.test(html));
 for(const id of ['signup-form','access-form']){
  const form=html.match(new RegExp('<form\\b[^>]*id="'+id+'"[^>]*>[\\s\\S]*?<\\/form>','i'))?.[0];
  assert(form,'missing '+id);
  assert.match(form,/data-preview-disabled="true"/);
  for(const control of form.matchAll(/<(?:input|select|button)\b[^>]*>/gi))assert.match(control[0],/\bdisabled\b/);
 }
 assert.match(html,/Signup unavailable/);
 assert.match(html,/Referral milestones are a planned feature/);
});

test('Preview executes actual customer interactions without configuration/session/analytics/signup requests',async ()=>{
 const ids=new Map();
 class Elem {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.handlers=new Map();this.style={setProperty:(k,v)=>this.style[k]=v};this.dataset={};this.attrs={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.checked=false;this.className='';this.offsetHeight=500;this.classList={add:n=>{this.className+=' '+n},remove:(...names)=>{this.className=this.className.split(' ').filter(x=>!names.includes(x)).join(' ')},contains:n=>this.className.split(' ').includes(n),toggle:n=>{this.classList.contains(n)?this.classList.remove(n):this.classList.add(n)}};}
  append(...children){this.children.push(...children)}replaceChildren(...children){this.children=[...children];this.textContent=children.map(x=>x.textContent||'').join('')}
  addEventListener(name,fn){this.handlers.set(name,fn)} setAttribute(k,v){this.attrs[k]=v} removeAttribute(k){delete this.attrs[k]}
  getAttribute(k){return this.attrs[k]||null} focus(){}scrollIntoView(){}select(){}setSelectionRange(){}
  setPointerCapture(){} releasePointerCapture(){} hasPointerCapture(){return true}
  getBoundingClientRect(){return {top:0,left:0,width:280,height:500}}
  reportValidity(){return true} querySelector(){return this.children[0]}
  reset(){throw Error('Preview must not submit or read signup data.')}
  async trigger(name,extra={}){if(this.handlers.has(name))await this.handlers.get(name)({preventDefault(){},currentTarget:this,target:this,pointerId:1,clientX:0,clientY:0,...extra});}
 }
 for(const match of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"[^>]*>/g)){
  assert(!ids.has(match[2]),'duplicate ID '+match[2]);
  const e=new Elem(match[1]);e.id=match[2];e.hidden=/\bhidden\b/.test(match[0]);e.disabled=/\bdisabled\b/.test(match[0]);ids.set(match[2],e);
 }
 const $=id=>{assert(ids.has(id),id+' missing');return ids.get(id)};
 $('member-dashboard').hidden=true;$('access-form').hidden=true;$('referral-note').hidden=true;
 $('access-form').append(new Elem('button'));
 const rootEl=new Elem('html');rootEl.dataset.preview='true';const meta=new Elem('meta');
 const chapters=[0,1,2].map(n=>{const e=new Elem('button');e.dataset.scene=String(n);return e});
 const doc={getElementById:$,documentElement:rootEl,createElement:tag=>new Elem(tag),createTextNode:text=>({textContent:text}),querySelector:s=>s.startsWith('meta')?meta:null,querySelectorAll:s=>s==='[data-scene]'?chapters:[],addEventListener(){}};
 const location={search:'?ref=fake-fixture&utm_source=fixture',origin:'https://example.test',hash:'',pathname:prefix};
 const window={location,matchMedia:()=>({matches:true}),addEventListener(){},scrollY:0,scrollTo(){}};
 const navigator={onLine:true};
 const calls=[];
 class Photo {set src(value){assert(!value.startsWith('/'));this.value=value;this.onerror?.();}}
 vm.runInNewContext(js,{document:doc,window,location,navigator,fetch:(...args)=>{calls.push(args);throw Error('Preview must not send network requests')},URL,URLSearchParams,AbortController,Date,Number,String,Error,Math,Set,Map,Image:Photo,localStorage:{getItem:()=>null,setItem(){}},setTimeout,clearTimeout,console,requestAnimationFrame:()=>1,cancelAnimationFrame(){}});
 const wait=async predicate=>{const deadline=Date.now()+2000;while(!predicate()){if(Date.now()>deadline)throw Error('UI did not reach expected state');await new Promise(r=>setTimeout(r,15))}};
 const oldTheme=rootEl.dataset.theme;await $('theme-toggle').trigger('click');assert.notEqual(rootEl.dataset.theme,oldTheme);
 const before=$('demo-photo-label').textContent;await $('demo-keep').trigger('click');await wait(()=>$('demo-photo-label').textContent!==before);assert.match($('demo-announcement').textContent,/Kept sample/);
 const beforeRemove=$('demo-photo-label').textContent;await $('demo-remove').trigger('click');await wait(()=>$('demo-photo-label').textContent!==beforeRemove);assert.match($('demo-announcement').textContent,/Queued sample/);
 // Revised card-gesture interaction: an incomplete/vertical/pointer-cancel
 // drag is not a decision, then a deliberate swipe and keyboard action move on.
 const deck=$('demo-deck'), beforeDrag=$('demo-photo-label').textContent;
 await deck.trigger('pointerdown',{clientX:30,clientY:30});
 await deck.trigger('pointermove',{clientX:40,clientY:130});
 await deck.trigger('pointerup',{clientX:40,clientY:130});
 assert.equal($('demo-photo-label').textContent,beforeDrag);
 await deck.trigger('pointerdown',{clientX:10,clientY:10});
 await deck.trigger('pointermove',{clientX:90,clientY:12});
 await deck.trigger('pointercancel');
 assert.equal($('demo-photo-label').textContent,beforeDrag);
 await deck.trigger('pointerdown',{clientX:10,clientY:10});
 await deck.trigger('pointermove',{clientX:100,clientY:12});
 await deck.trigger('pointerup',{clientX:100,clientY:12});
 await wait(()=>$('demo-photo-label').textContent!==beforeDrag);
 assert.match($('demo-announcement').textContent,/Kept sample/);
 const beforeKey=$('demo-photo-label').textContent;
 await deck.trigger('keydown',{key:'ArrowLeft'});await wait(()=>$('demo-photo-label').textContent!==beforeKey);
 assert.match($('demo-announcement').textContent,/Queued sample/);
 await chapters[1].trigger('click');assert.match($('cinema-title').textContent,/choose|swipe|keep/i);
 $('email').value='should-not-be-read@example.test';$('name').value='No signup';$('consent').checked=true;
 await $('signup-form').trigger('submit');assert($('submit-signup').disabled);
 await $('access-toggle').trigger('click');assert($('access-form').hidden);
 await $('access-form').trigger('submit');assert($('member-dashboard').hidden);
 assert($('referral-note').hidden);
 await new Promise(r=>setTimeout(r,50));
 assert.deepEqual(calls,[]);
});
