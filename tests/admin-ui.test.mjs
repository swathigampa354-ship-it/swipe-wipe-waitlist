// Exercises the actual admin script against the actual local HTTP/SQLite server.
// A minimal DOM test double is used; this is not a graphical browser test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import vm from 'node:vm';

test('Admin UI: session, stats, members, settings, campaign, delete and logout through live API', async t=>{
 const tmp=mkdtempSync(join(tmpdir(),'swipe-wipe-admin-ui-'));
 const sock=createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));const url='http://127.0.0.1:'+port;
 const password='fixture-only-password-12345678', secret='fixture-only-secret-012345678901234567890123456';
 const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:String(port),PUBLIC_URL:url,DB_PATH:join(tmp,'db.sqlite'),ADMIN_PASSWORD:password,APP_SECRET:secret,PRODUCTION:'0',DOUBLE_OPT_IN:'0'},stdio:['ignore','pipe','pipe']});
 t.after(async()=>{if(server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}rmSync(tmp,{recursive:true,force:true});});
 await new Promise((r,j)=>{server.stdout.on('data',x=>{if(x.toString().includes('listening'))r()});server.once('exit',c=>j(Error('server exited: '+c)));setTimeout(()=>j(Error('start timeout')),5000).unref()});
 const signup=await fetch(url+'/api/signup',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({email:'admin-ui-test@example.test',name:'Fixture Person',device:'Android',consent:true})});assert.equal(signup.status,201);
 const ids=new Map(), confirmations=[], changes=[], classes=new Map();
 class Elem {
  constructor(tag='div'){this.tagName=tag;this.children=[];this.handlers=new Map();this.style={};this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.dataset={};this.className='';this.classList={toggle:(name,on)=>{const set=new Set(this.className.split(' ').filter(Boolean));if(on)set.add(name);else set.delete(name);this.className=[...set].join(' ');}};}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  replaceChildren(...children){this.children=[];this.append(...children)}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
  addEventListener(name,fn){this.handlers.set(name,fn)}
  setAttribute(k,v){this[k]=v}
  focus(){}
  scrollIntoView(){}
  querySelectorAll(selector){const out=[];for(const c of this.children){if((selector.startsWith('.')&&c.className.split(' ').includes(selector.slice(1)))||(selector.startsWith('button')&&c.tagName==='button'))out.push(c);out.push(...c.querySelectorAll(selector));}return out;}
  querySelector(selector){return this.querySelectorAll(selector)[0];}
  async trigger(name){if(this.handlers.has(name))await this.handlers.get(name)({preventDefault(){},currentTarget:this,target:this});}
 }
 const html=readFileSync('public/admin.html','utf8');for(const m of html.matchAll(/<([a-z]+)[^>]*\bid="([^"]+)"/g)){assert(!ids.has(m[2]));const node=new Elem(m[1]);node.id=m[2];ids.set(m[2],node)}
 const $=id=>{assert(ids.has(id),id+' missing');return ids.get(id)};
 for(const id of ['login-form','config-form','search-form','campaign-form']){const button=new Elem('button');button.type='submit';$(id).append(button)}
 for(const [id,v] of [['segment','all'],['campaign-segment','subscribed'],['campaign-kind','launch']])$(id).value=v;
 const nav=['overview','members','settings','campaigns'].map(id=>{const e=new Elem('button');e.dataset.section=id;return e});
 classes.set('.nav-button',nav);classes.set('.view',nav.map(e=>$(e.dataset.section)));
 const doc={getElementById:$,createElement:tag=>new Elem(tag),querySelectorAll:s=>classes.get(s)||[]};
 let cookie='';
 async function request(path,options={}){const response=await fetch(url+path,{...options,headers:{...options.headers,...(options.method==='POST'?{Origin:url}:{}),...(cookie?{Cookie:cookie}:{})}});const set=response.headers.get('set-cookie');if(set)cookie=set.split(';')[0];changes.push([path,response.status]);return response;}
 vm.runInNewContext(readFileSync('public/admin.js','utf8'),{document:doc,fetch:request,confirm:message=>{confirmations.push(message);return true;},URL,URLSearchParams,Date,Number,String,Error,Math,Set,console});
 async function wait(predicate){const deadline=Date.now()+3000;while(!predicate()){if(Date.now()>deadline)throw Error('UI did not reach expected state');await new Promise(r=>setTimeout(r,20))}}
 await wait(()=>changes.some(([p,s])=>p==='/api/admin/me'&&s===401));
 $('password').value=password;await $('login-form').trigger('submit');await wait(()=>$('stats').children.length===5&&$('outbox').textContent.includes('not sent'));
 assert.equal($('login').hidden,true);assert.equal($('workspace').hidden,false);assert.equal($('stats').children[0].children[0].textContent,'1');assert.match($('outbox').textContent,/not sent/);
 await nav[1].trigger('click');assert.equal($('member-rows').children.length,1);assert.equal($('member-rows').children[0].children[0].children[0].textContent,'Fixture Person');assert.match($('csv').href,/members.csv/);
 await $('member-rows').children[0].children[5].children[0].trigger('click');await wait(()=>$('member-actions').children.length===4);assert.equal($('member-detail').hidden,false);assert($('details').children.some(e=>e.textContent==='admin-ui-test@example.test'));assert.equal($('member-actions').children.length,4);
 // The details click handler launches a promise so wait for the actual detail update.
 await nav[2].trigger('click');assert.equal($('heroHeadline').value,'Clean your camera roll one swipe at a time');assert.equal($('milestones').children.length,4);
 $('launchLabel').value='Fixture launch';$('analyticsEnabled').checked=false;await $('config-form').trigger('submit');assert.match($('notice').textContent,/saved successfully/);assert.equal((await (await fetch(url+'/api/config')).json()).config.launchLabel,'Fixture launch');
 await nav[0].trigger('click');assert.equal($('referrals').children[2].children[1].textContent,'Analytics disabled');
 await nav[3].trigger('click');assert.match($('recipient-count').textContent,/1 currently eligible/);await $('campaign-form').trigger('submit');assert.match(confirmations[0],/1 eligible recipients/);assert.match($('notice').textContent,/1 queued/);
 await nav[1].trigger('click');await $('member-rows').children[0].children[5].children[0].trigger('click');await wait(()=>$('member-actions').children.length===4);
 await $('member-actions').children[3].trigger('click');assert.match(confirmations[1],/Permanently delete/);assert.match($('member-total').textContent,/0 matching/);
 await $('logout').trigger('click');assert.equal($('login').hidden,false);assert.equal($('workspace').hidden,true);assert.equal((await fetch(url+'/api/admin/stats',{headers:{Cookie:cookie}})).status,401);
});
