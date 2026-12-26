import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createServer} from 'node:net';
const folder=mkdtempSync(join(tmpdir(),'swipe-wipe-advanced-')),dbPath=join(folder,'test.sqlite');
let proc,url,memberCookie,code,db,adminCookie,csrf;
const pw='test-only-password-very-long',sec='test-only-secret-for-automated-check-123456789';
const call=async (p,data,cookie,csrf)=>{const r=await fetch(url+p,{method:data?'POST':'GET',headers:{...(data?{Origin:url,'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF':csrf}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],body:await r.json()}};
const signup=(email,extra={})=>call('/api/signup',{email,consent:true,device:'Android',...extra});
const tokenLink=(kind,email)=>db.prepare('SELECT body FROM outbox WHERE kind=? AND to_email=? ORDER BY id DESC LIMIT 1').get(kind,email).body.match(/https?:\/\/[^\s]+/)[0];
before(async()=>{const sock=createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));url='http://127.0.0.1:'+port;proc=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',PUBLIC_URL:url,DB_PATH:dbPath,ADMIN_PASSWORD:pw,APP_SECRET:sec,PRODUCTION:'0',DOUBLE_OPT_IN:'1'},stdio:['ignore','pipe','pipe']});await new Promise((r,j)=>{proc.stdout.on('data',x=>{if(x.toString().includes('listening'))r()});proc.on('exit',c=>j(Error('startup '+c)));setTimeout(()=>j(Error('timeout')),5000).unref()});db=new DatabaseSync(dbPath);});
after(async()=>{if(db)db.close();if(proc&&!proc.killed){proc.kill();await new Promise(r=>proc.on('exit',r))}rmSync(folder,{recursive:true,force:true})});
test('double opt-in required before being counted; confirmation link single-use',async()=>{const r=await signup('owner@example.test',{name:'=SUM(1,2)'});assert.equal(r.status,201);assert.equal(r.body.member.confirmed,false);assert.equal(r.body.member.rank,null);memberCookie=r.cookie;code=r.body.member.code;assert.equal(db.prepare("SELECT count(*) n FROM outbox WHERE kind='confirmation'").get().n,0);let link=tokenLink('double_opt_in','owner@example.test');assert.equal((await fetch(link,{redirect:'manual'})).status,303);assert.equal((await fetch(link,{redirect:'manual'})).status,400);let me=await call('/api/me',null,memberCookie);assert.equal(me.body.member.confirmed,true);assert.equal(me.body.member.rank,1)});
test('referral valid only after referred signup confirmation',async()=>{assert.equal((await fetch(url+'/join?ref='+code)).status,200);const r=await signup('ref@example.test',{ref:code});assert.equal(r.body.member.confirmed,false);assert.equal((await call('/api/me',null,memberCookie)).body.member.referralCount,0);assert.equal((await fetch(tokenLink('double_opt_in','ref@example.test'),{redirect:'manual'})).status,303);assert.equal((await call('/api/me',null,memberCookie)).body.member.referralCount,1)});
test('expired referral accepts member but gives no credit',async()=>{db.prepare('UPDATE members SET created_at=? WHERE email=?').run(Date.now()-100*86400000,'owner@example.test');const r=await signup('expired@example.test',{ref:code});assert.equal(r.status,201);assert.equal(db.prepare('SELECT referrer FROM members WHERE email=?').get('expired@example.test').referrer,null);assert.equal((await call('/api/me',null,memberCookie)).body.member.referralCount,1)});
test('expired token denied without changing state',async()=>{const link=tokenLink('double_opt_in','expired@example.test');db.prepare("UPDATE tokens SET expires=0 WHERE type='confirm'").run();assert.equal((await fetch(link,{redirect:'manual'})).status,400);assert.equal(db.prepare("SELECT confirmed FROM members WHERE email='expired@example.test'").get().confirmed,0)});
test('CSV neutralizes spreadsheet formula; dev outbox status explicit',async()=>{const admin=await call('/api/admin/login',{password:pw});adminCookie=admin.cookie;csrf=admin.body.csrf;let response=await fetch(url+'/api/admin/members.csv',{headers:{Cookie:adminCookie}});assert.equal(response.status,200);assert((await response.text()).includes("'=SUM(1,2)"));assert.equal((await call('/api/admin/outbox',null,adminCookie)).body.delivered,0)});
test('startup rejects missing/placeholder secrets and unsupported DB path',()=>{const r=spawnSync(process.execPath,['server.mjs'],{env:{...process.env,ADMIN_PASSWORD:'',APP_SECRET:'',PRODUCTION:'0'},encoding:'utf8',timeout:3000});assert.notEqual(r.status,0);assert(r.stderr.includes('Configure ADMIN_PASSWORD'));const bad=spawnSync(process.execPath,['server.mjs'],{env:{...process.env,ADMIN_PASSWORD:pw,APP_SECRET:sec,DB_PATH:'/dev/null/illegal.sqlite',PRODUCTION:'0'},encoding:'utf8',timeout:3000});assert.notEqual(bad.status,0)});
test('landing, admin, all local asset paths and canonical social PNG served from actual HTTP',async()=>{
 for(const path of ['/','/admin']){
   const response=await fetch(url+path);assert.equal(response.status,200);const html=await response.text();
   assert.equal(response.headers.get('x-content-type-options'),'nosniff');
   assert.equal(response.headers.get('x-frame-options'),'DENY');
   if(path==='/'){assert(html.includes('href="'+url+'/"'));assert(html.includes(url+'/assets/social.png'));assert(html.includes('Clean your camera roll'));assert(html.includes('application/ld+json'))}
   const refs=[...html.matchAll(/(?:src|href)="(\/[a-zA-Z0-9_./-]+)"/g)].map(x=>x[1]);
   for(const ref of new Set(refs))assert.equal((await fetch(url+ref)).status,ref.startsWith('/api/admin/')?401:200,'asset '+ref);
 }
 const png=await fetch(url+'/assets/social.png');assert.equal(png.status,200);assert.equal(png.headers.get('content-type'),'image/png');
});
