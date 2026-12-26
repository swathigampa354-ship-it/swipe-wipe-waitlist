import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {mkdirSync,readFileSync,existsSync,statSync,chmodSync} from 'node:fs';
import {dirname,join,resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT=dirname(fileURLToPath(import.meta.url));
if(existsSync(join(ROOT,'.env'))) process.loadEnvFile(join(ROOT,'.env'));
const env=process.env;
const HOST=env.HOST||'127.0.0.1',PORT=Number(env.PORT||8080);
const PROD=env.PRODUCTION==='1';
const ADMIN=env.ADMIN_PASSWORD||'',SECRET=env.APP_SECRET||'';
if(ADMIN.length<16||SECRET.length<32||ADMIN.startsWith('replace-with')||SECRET.startsWith('replace-with')) throw Error('Configure ADMIN_PASSWORD (16+) and APP_SECRET (32+) first. See .env.example.');
const initialUrl=new URL(env.PUBLIC_URL||'http://127.0.0.1:'+PORT);
if(!['http:','https:'].includes(initialUrl.protocol)||initialUrl.username||initialUrl.password||(PROD&&initialUrl.protocol!=='https:')) throw Error('Set a valid HTTPS PUBLIC_URL for production.');
if(!PROD&&!['127.0.0.1','::1','localhost'].includes(HOST)) throw Error('Non-loopback bind requires PRODUCTION=1 and HTTPS PUBLIC_URL.');
const path=resolve(ROOT,env.DB_PATH||'data/waitlist.sqlite');
mkdirSync(dirname(path),{recursive:true,mode:0o700});
const db=new DatabaseSync(path);
chmodSync(path,0o600);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
db.exec(`
CREATE TABLE IF NOT EXISTS members(
 id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,device TEXT NOT NULL,code TEXT NOT NULL UNIQUE,
 referrer TEXT REFERENCES members(id) ON DELETE SET NULL,created_at INTEGER NOT NULL,consent INTEGER NOT NULL,
 consent_at INTEGER NOT NULL,invited INTEGER NOT NULL DEFAULT 0,unsubscribed INTEGER NOT NULL DEFAULT 0,
 confirmed INTEGER NOT NULL DEFAULT 1,source TEXT NOT NULL,utm TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS member_created ON members(created_at);
CREATE INDEX IF NOT EXISTS member_ref ON members(referrer,confirmed);
CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY,type TEXT NOT NULL,member TEXT REFERENCES members(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS token_expiry ON tokens(expires);
CREATE TABLE IF NOT EXISTS analytics(id INTEGER PRIMARY KEY,ts INTEGER NOT NULL,event TEXT NOT NULL,source TEXT NOT NULL,device TEXT NOT NULL DEFAULT '',ref TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS analytics_event ON analytics(event,ts);
CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,member TEXT REFERENCES members(id) ON DELETE CASCADE,kind TEXT NOT NULL,to_email TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'DEV_NOT_SENT');
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
`);
const defaults={siteName:'Swipe Wipe',launchLabel:'Launching soon',heroHeadline:'Clean your camera roll one swipe at a time',heroSubtitle:'Keep the moments that matter. Review the rest, one effortless swipe at a time.',publicUrl:initialUrl.origin,socials:{instagram:'',x:'',youtube:'',facebook:''},analyticsEnabled:true,referralExpiresDays:90,doubleOptIn:env.DOUBLE_OPT_IN==='1',privacyText:'DRAFT FOR REVIEW — This waitlist collects email, optional name, device preference, consent and referral/source information. Data is used to administer early access and launch updates. You may unsubscribe using the link in emails or request deletion from the operator. The app is planned; this website does not access your gallery. Complete operator identity, contact, retention, processors, applicable rights and jurisdiction before a public launch.',termsText:'DRAFT FOR REVIEW — Joining the waitlist is not a purchase or a guarantee of release, pricing, platform support or a reward. Planned features and rewards may change. Complete the operator name, legal contact, eligibility, jurisdiction and governing terms before public launch.',legalReviewed:false};
const milestonesDefault=[{count:1,label:'Launch updates'},{count:3,label:'Priority access'},{count:5,label:'Premium trial'},{count:10,label:'Extended premium'}];
let config={...defaults,...JSON.parse(db.prepare("SELECT value FROM settings WHERE key='config'").get()?.value||'{}')};
const persistedOrigin=new URL(config.publicUrl);
if(PROD&&persistedOrigin.protocol!=='https:') throw Error('Stored publicUrl must be HTTPS before production starts. Update it locally in Admin first.');
let milestones=JSON.parse(db.prepare("SELECT value FROM settings WHERE key='milestones'").get()?.value||'null')||milestonesDefault;
const publicConfig=()=>Object.fromEntries(Object.entries(config).filter(([k])=>!['privacyText','termsText','legalReviewed'].includes(k)));
const day=86400000, now=()=>Date.now();
const hash=x=>createHash('sha256').update(x).digest('hex');
const sign=x=>createHmac('sha256',SECRET).update(x).digest('hex');
const random=(bytes=32)=>randomBytes(bytes).toString('base64url');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
const run=(sql,...args)=>db.prepare(sql).run(...args);
const get=(sql,...args)=>db.prepare(sql).get(...args);
const all=(sql,...args)=>db.prepare(sql).all(...args);
const count=(sql,...args)=>Number(get(sql,...args)?.n||0);
const text=(x,max=160)=>typeof x==='string'?x.trim().slice(0,max):'';
const normEmail=x=>typeof x==='string'&&x.trim().length<=254?x.trim().toLowerCase():'';
const validEmail=x=>x.length<=254&&/^[^\s@<>#,;]+@[^\s@<>#,;]+\.[A-Za-z0-9-]{2,63}$/.test(x);
const cleanSource=x=>text(x,60).replace(/[^\w .:/+-]/g,'')||'direct';
const devices=['Android','iPhone','Both','Unknown'];
const sanitizeUTM=x=>Object.fromEntries(['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].map(k=>[k,cleanSource(x?.[k]||'')]).filter(([,v])=>v!=='direct'));
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const sourceOf=x=>cleanSource(x?.utm_source||x?.source||'');
const cookie=(name,value,age)=>`${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${PROD?'; Secure':''}`;
const cookies=req=>Object.fromEntries((req.headers.cookie||'').split(';').map(v=>v.trim().split('=')).filter(x=>x.length===2).map(([k,v])=>{try{return [k,decodeURIComponent(v)]}catch{return [k,'']}}));
function token(type,member=null,ttl=day*30){const value=random();run('INSERT INTO tokens VALUES(?,?,?,?)',hash(value),type,member,now()+ttl);return value}
function findToken(req,name,type){const value=cookies(req)[name];if(!value)return null;return get('SELECT * FROM tokens WHERE hash=? AND type=? AND expires>=?',hash(value),type,now())||null}
function consume(value,type){const row=get('SELECT * FROM tokens WHERE hash=? AND type=? AND expires>=?',hash(String(value||'')),type,now());if(row)run('DELETE FROM tokens WHERE hash=?',row.hash);return row}
function memberOf(req){const t=findToken(req,'sw_member','member');return t?get('SELECT * FROM members WHERE id=?',t.member):null}
function csrf(t){return sign('admin:'+t.hash)}
function adminOf(req){return findToken(req,'sw_admin','admin')}
function record(event,source='direct',device='',ref=''){if(config.analyticsEnabled)run('INSERT INTO analytics(ts,event,source,device,ref) VALUES(?,?,?,?,?)',now(),event,cleanSource(source),devices.includes(device)?device:'',text(ref,20))}
function outbox(member,kind,subject,body){const un=token('unsubscribe',member.id,365*day);run('INSERT INTO outbox(member,kind,to_email,subject,body,created_at) VALUES(?,?,?,?,?,?)',member.id,kind,member.email,subject,body+'\n\nUnsubscribe: '+config.publicUrl+'/unsubscribe?token='+encodeURIComponent(un),now())}
const countRefs=id=>count('SELECT count(*) n FROM members WHERE referrer=? AND confirmed=1',id);
function profile(m){const refs=countRefs(m.id), rank=1+count('WITH counts AS (SELECT referrer,count(*) n FROM members WHERE confirmed=1 GROUP BY referrer) SELECT count(*) n FROM members a LEFT JOIN counts c ON c.referrer=a.id WHERE a.confirmed=1 AND (COALESCE(c.n,0)>? OR (COALESCE(c.n,0)=? AND (a.created_at<? OR (a.created_at=? AND a.id<?))))',refs,refs,m.created_at,m.created_at,m.id);
 return {name:m.name,device:m.device,rank:m.confirmed?rank:null,referralCount:countRefs(m.id),code:m.code,referralLink:config.publicUrl+'/join?ref='+m.code,joinedAt:new Date(m.created_at).toISOString(),confirmed:Boolean(m.confirmed),invited:Boolean(m.invited),unsubscribed:Boolean(m.unsubscribed)}}
function adminMember(m){return {id:m.id,email:m.email,name:m.name,device:m.device,code:m.code,referralCount:countRefs(m.id),createdAt:new Date(m.created_at).toISOString(),invited:Boolean(m.invited),consent:Boolean(m.consent),unsubscribed:Boolean(m.unsubscribed),confirmed:Boolean(m.confirmed),source:m.source}}
function accessMail(m){const t=token('access',m.id,15*60*1000);outbox(m,'access','Open your Swipe Wipe waitlist dashboard', 'One-time access link (15 minutes): '+config.publicUrl+'/access?token='+encodeURIComponent(t))}
function confirmNotice(m){outbox(m,'confirmation','Welcome to the Swipe Wipe waitlist','You are on the waitlist! Your private dashboard is available from a secure sign-in link. Your referral link: '+config.publicUrl+'/join?ref='+m.code)}
function referNotice(m){if(m.referrer){const r=get('SELECT * FROM members WHERE id=?',m.referrer);if(r&&!r.unsubscribed)outbox(r,'referral','Your Swipe Wipe referral progress','A valid referral joined. You have '+countRefs(r.id)+' credited referral(s).');record('referral_conversion',m.source,m.device)}}
const rate=new Map();function limited(req,bucket,limit,period){const t=now();const key=bucket+':'+sign(req.socket.remoteAddress||'unknown');if(rate.size>5000)for(const [k,v] of rate)if(v.end<t)rate.delete(k);if(rate.size>6000&&!rate.has(key))return true;let item=rate.get(key);if(!item||item.end<=t)item={n:0,end:t+period};item.n++;rate.set(key,item);return item.n>limit}
function security(res,mime){res.setHeader('Content-Type',mime);res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'");res.setHeader('Cache-Control','no-store');if(PROD)res.setHeader('Strict-Transport-Security','max-age=31536000')}
function send(res,status,body,mime='application/json; charset=utf-8',headers={}){security(res,mime);res.writeHead(status,headers);res.end(mime.startsWith('application/json')?JSON.stringify(body):body)}
const json=(res,status,body,headers)=>send(res,status,body,undefined,headers);
const fail=(res,status,message)=>json(res,status,{ok:false,error:message,message});
function redirect(res,path,headers={}){security(res,'text/plain');res.writeHead(303,{Location:path,...headers});res.end('Redirecting');}
function requestOrigin(req){return config.publicUrl}
function sameOrigin(req){return req.headers.origin===requestOrigin(req)&&!['cross-site'].includes(req.headers['sec-fetch-site'])}
async function body(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Object.assign(Error('JSON required'),{status:415});let n=0,parts=[];for await(const p of req){n+=p.length;if(n>32768)throw Object.assign(Error('Request too large'),{status:413});parts.push(p)}const value=JSON.parse(Buffer.concat(parts).toString('utf8'));if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Invalid JSON body');return value}
function segmentFilter(seg,q){let cond=[],args=[];if(seg==='subscribed')cond.push('unsubscribed=0 AND confirmed=1');else if(seg==='invited')cond.push('invited=1');else if(seg==='not_invited')cond.push('invited=0 AND confirmed=1 AND unsubscribed=0');else if(devices.includes(seg)){cond.push('device=?');args.push(seg)}else if(seg&&seg!=='all')throw Error('Invalid segment');if(q){cond.push("(instr(lower(email),?)>0 OR instr(lower(name),?)>0 OR instr(lower(code),?)>0)");args.push(q,q,q)}return [(cond.length?' WHERE '+cond.join(' AND '):''),args]}
function normalizeConfig(x){const next={...config};
 for(const k of ['siteName','launchLabel','heroHeadline','heroSubtitle','privacyText','termsText'])if(k in x){if(typeof x[k]!=='string'||!x[k].trim()||x[k].length>(k.endsWith('Text')?15000:400))throw Error('Invalid '+k);next[k]=x[k].trim()}
 for(const k of ['analyticsEnabled','doubleOptIn','legalReviewed'])if(k in x){if(typeof x[k]!=='boolean')throw Error('Invalid '+k);next[k]=x[k]}
 if('referralExpiresDays'in x){if(!Number.isInteger(x.referralExpiresDays)||x.referralExpiresDays<1||x.referralExpiresDays>3650)throw Error('Invalid referral expiry');next.referralExpiresDays=x.referralExpiresDays}
 if('publicUrl'in x){const u=new URL(x.publicUrl);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.pathname!=='/'||u.search||u.hash||(PROD&&u.protocol!=='https:'))throw Error('Invalid origin');next.publicUrl=u.origin}
 if('socials'in x){for(const k of Object.keys(next.socials)){const v=x.socials?.[k]||'';if(v){const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error('Social links must use HTTPS');}next.socials={...next.socials,[k]:v}}}
 return next;}
function normalizeMilestones(x){if(!Array.isArray(x)||!x.length||x.length>12)throw Error('Invalid milestones');let last=0;return x.map(m=>{if(!Number.isInteger(m.count)||m.count<=last||m.count>100000||!text(m.label,100))throw Error('Milestones must be in increasing order');last=m.count;return {count:m.count,label:text(m.label,100)}})}
function htmlDoc(title,inner){return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escapeHtml(title)+'</title><link rel="stylesheet" href="/styles.css"></head><body><main class="legal-page" style="max-width:760px;margin:60px auto;padding:24px"><p><a href="/">← Swipe Wipe</a></p><h1>'+escapeHtml(title)+'</h1>'+inner+'</main></body></html>'}
function serveFile(res,file){const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff':'font/woff','.txt':'text/plain; charset=utf-8'}[extname(file)];if(!mime||!existsSync(file)||!statSync(file).isFile())return fail(res,404,'Not found');let content=readFileSync(file);if(file.endsWith('/index.html')){
 const origin=escapeHtml(config.publicUrl), site=escapeHtml(config.siteName), headline=escapeHtml(config.heroHeadline);
 content=Buffer.from(content.toString()
   .replace(/<title>[^<]*<\/title>/,'<title>'+site+' — '+headline+'</title>')
   .replace(/<link rel="canonical" href="[^"]*">/,'<link rel="canonical" href="'+origin+'/">')
   .replace(/<meta property="og:image" content="[^"]*">/,'<meta property="og:image" content="'+origin+'/assets/social.png"><meta property="og:url" content="'+origin+'/"><meta name="twitter:image" content="'+origin+'/assets/social.png">')
   .replace(/<meta property="og:title" content="[^"]*">/,'<meta property="og:title" content="'+site+' — '+headline+'">')
   .replaceAll('__PUBLIC_URL__',origin));
}return send(res,200,content,mime)}
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname;const method=req.method;
  if(method==='POST'&&!sameOrigin(req))return fail(res,403,'Request origin not allowed.');
  if(method==='GET'&&(p==='/'||p==='/join')){
   if(p==='/join'){const r=text(u.searchParams.get('ref'),20);if(r&&get('SELECT id FROM members WHERE code=? AND confirmed=1 AND created_at>?',r,now()-config.referralExpiresDays*day))record('referral_visit','referral','',r)}
   return serveFile(res,join(ROOT,'public/index.html'));
  }
  if(method==='GET'&&p==='/admin')return serveFile(res,join(ROOT,'public/admin.html'));
  if(method==='GET'&&['/privacy','/terms'].includes(p))return send(res,200,htmlDoc(p==='/privacy'?'Privacy policy':'Terms of use',(!config.legalReviewed?'<p><strong>Draft — operator approval required before public launch.</strong></p>':'')+'<p style="white-space:pre-wrap">'+escapeHtml(p==='/privacy'?config.privacyText:config.termsText)+'</p>'),'text/html; charset=utf-8');
  if(method==='GET'&&p==='/robots.txt')return send(res,200,'User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /access\nDisallow: /confirm\nDisallow: /unsubscribe\nSitemap: '+config.publicUrl+'/sitemap.xml\n','text/plain');
  if(method==='GET'&&p==='/sitemap.xml')return send(res,200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/privacy','/terms'].map(x=>'<url><loc>'+escapeHtml(config.publicUrl+x)+'</loc></url>').join('')+'</urlset>','application/xml');
  if(method==='GET'&&p==='/api/config')return json(res,200,{config:publicConfig(),milestones});
  if(method==='GET'&&p==='/api/me'){const m=memberOf(req);if(!m)return fail(res,401,'Not signed in');return json(res,200,{member:profile(m),config:publicConfig(),milestones})}
  if(method==='POST'&&p==='/api/signup'){
   if(limited(req,'signup',12,10*60*1000))return fail(res,429,'Too many attempts. Please try again later.');
   const b=await body(req);const email=normEmail(b.email),name=text(b.name,80),device=devices.includes(b.device)?b.device:'Unknown';
   if(b.website)return fail(res,400,'Could not submit form.');
   if(!validEmail(email)||b.consent!==true)return fail(res,400,'Enter a valid email and accept the waitlist consent.');
   if(b.name!==undefined&&(typeof b.name!=='string'||b.name.length>80))return fail(res,400,'Invalid name.');
   const existing=get('SELECT * FROM members WHERE email=?',email);
   if(existing){if(memberOf(req)?.id===existing.id)return json(res,200,{ok:true,status:'existing',member:profile(existing),dashboard:profile(existing),milestones});if(!existing.unsubscribed){
      if(existing.confirmed)accessMail(existing);
      else{const t=token('confirm',existing.id,day);outbox(existing,'double_opt_in','Confirm early access','Confirm your email: '+config.publicUrl+'/confirm?token='+encodeURIComponent(t))}
    }return json(res,202,{ok:true,status:'request_received',message:'Your request was received. If eligible, an access or confirmation message has been queued. Development mode does not send mail.'})}
   const code=random(9),id=random(16),ref=text(b.ref,20);const referrer=ref?get('SELECT * FROM members WHERE code=? AND confirmed=1 AND created_at>? AND email<>?',ref,now()-config.referralExpiresDays*day,email):null;
   const utm=sanitizeUTM(b.utm),source=referrer?'referral':sourceOf(utm);
   const confirmed=config.doubleOptIn?0:1;
   db.exec('BEGIN IMMEDIATE');let m;
   try{run('INSERT INTO members(id,email,name,device,code,referrer,created_at,consent,consent_at,confirmed,source,utm) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',id,email,name,device,code,referrer?.id||null,now(),1,now(),confirmed,source,JSON.stringify(utm));m=get('SELECT * FROM members WHERE id=?',id);
    if(confirmed){confirmNotice(m);referNotice(m);record('signup',source,device)}else {const t=token('confirm',id,day);outbox(m,'double_opt_in','Confirm early access','Confirm your email: '+config.publicUrl+'/confirm?token='+encodeURIComponent(t))}
    db.exec('COMMIT');
   }catch(e){db.exec('ROLLBACK');throw e}
   const session=token('member',id);
   return json(res,201,{ok:true,status:'joined',member:profile(m),dashboard:profile(m),milestones,emailDelivery:'DEV_NOT_SENT'}, {'Set-Cookie':cookie('sw_member',session,30*86400)});
  }
  if(method==='POST'&&p==='/api/access'){if(limited(req,'access',6,15*60*1000))return fail(res,429,'Try again later');const b=await body(req),m=get('SELECT * FROM members WHERE email=?',normEmail(b.email));if(m&&!m.unsubscribed)accessMail(m);return json(res,200,{ok:true,message:'If eligible, a one-time access link has been queued. Development mode does not send email.'})}
  if(method==='POST'&&p==='/api/logout'){const t=findToken(req,'sw_member','member');if(t)run('DELETE FROM tokens WHERE hash=?',t.hash);return json(res,200,{ok:true},{'Set-Cookie':cookie('sw_member','',0)})}
  if(method==='GET'&&['/access','/confirm','/unsubscribe'].includes(p)){
   const type=p.slice(1),t=text(u.searchParams.get('token'),100);
   // Unsubscribe is intentionally explicit POST after token-bearing GET, to avoid link scanners opting out.
   if(type==='unsubscribe'){const valid=get('SELECT * FROM tokens WHERE hash=? AND type=? AND expires>=?',hash(t),type,now());return send(res,valid?200:400,htmlDoc('Unsubscribe',valid?'<form method="POST" action="/unsubscribe"><input name="token" type="hidden" value="'+escapeHtml(t)+'"><p>Stop launch emails?</p><button type="submit">Confirm unsubscribe</button></form>':'<p>Link expired or invalid.</p>'),'text/html; charset=utf-8')}
   const row=consume(t,type);if(!row)return send(res,400,htmlDoc('Link expired','<p>Request a new access link from the waitlist.</p>'),'text/html; charset=utf-8');
   const m=get('SELECT * FROM members WHERE id=?',row.member);if(!m)return fail(res,404,'Member not found');
   if(type==='confirm'&&!m.confirmed){run('UPDATE members SET confirmed=1 WHERE id=?',m.id);confirmNotice(m);referNotice(m);record('signup',m.source,m.device)}
   return redirect(res,'/#my-waitlist',{'Set-Cookie':cookie('sw_member',token('member',m.id),30*86400)})
  }
  if(method==='POST'&&p==='/unsubscribe'){
   let data='';for await(const chunk of req){data+=chunk;if(data.length>500)return fail(res,413,'Too large')}
   const row=consume(new URLSearchParams(data).get('token'),'unsubscribe');
   if(!row)return fail(res,400,'Invalid or expired link');
   run('UPDATE members SET unsubscribed=1 WHERE id=?',row.member);
   run("DELETE FROM outbox WHERE member=? AND status='DEV_NOT_SENT'",row.member);
   return send(res,200,htmlDoc('Unsubscribed','<p>You have unsubscribed from Swipe Wipe launch emails.</p>'),'text/html; charset=utf-8')
  }
  if(method==='POST'&&p==='/api/analytics'){
   if(!config.analyticsEnabled)return json(res,200,{ok:true,enabled:false});
   if(limited(req,'analytics',120,60000))return fail(res,429,'Try again later');
   const b=await body(req);if(!['page_view','cta_click','form_start','faq_expand','device_selected'].includes(b.event))return fail(res,400,'Unsupported analytics event');
   record(b.event,sourceOf({...sanitizeUTM(b.utm),source:b.source}),b.device);return json(res,200,{ok:true});
  }
  if(p.startsWith('/api/admin/')){
   if(p==='/api/admin/login'&&method==='POST'){
    if(limited(req,'admin',8,15*60*1000))return fail(res,429,'Too many attempts');
    const b=await body(req);if(!eq(b.password,ADMIN))return fail(res,401,'Invalid credentials');
    const old=adminOf(req);if(old)run('DELETE FROM tokens WHERE hash=?',old.hash);
    const val=token('admin',null,8*60*60*1000);return json(res,200,{ok:true,authenticated:true,csrf:sign('admin:'+hash(val))},{'Set-Cookie':cookie('sw_admin',val,8*3600)})
   }
   const a=adminOf(req);if(!a)return fail(res,401,'Admin sign-in required');
   if(method==='POST'&&!eq(req.headers['x-csrf'],csrf(a)))return fail(res,403,'Invalid CSRF token');
   if(p==='/api/admin/me'&&method==='GET')return json(res,200,{authenticated:true,csrf:csrf(a)});
   if(p==='/api/admin/logout'&&method==='POST'){run('DELETE FROM tokens WHERE hash=?',a.hash);return json(res,200,{ok:true},{'Set-Cookie':cookie('sw_admin','',0)})}
   if(p==='/api/admin/stats'&&method==='GET'){
    const visits=count("SELECT count(*) n FROM analytics WHERE event='referral_visit'"),signups=count('SELECT count(*) n FROM members WHERE referrer IS NOT NULL AND confirmed=1');
    return json(res,200,{total:count('SELECT count(*) n FROM members'),today:count('SELECT count(*) n FROM members WHERE created_at>=?',now()-day),week:count('SELECT count(*) n FROM members WHERE created_at>=?',now()-7*day),devices:Object.fromEntries(devices.map(d=>[d,count('SELECT count(*) n FROM members WHERE device=?',d)])),referrals:{visits,signups,conversion:visits&&config.analyticsEnabled?signups/visits:null,analyticsEnabled:config.analyticsEnabled},topSources:all('SELECT source,count(*) count FROM members GROUP BY source ORDER BY count DESC LIMIT 10'),subscribed:count('SELECT count(*) n FROM members WHERE unsubscribed=0 AND confirmed=1'),invited:count('SELECT count(*) n FROM members WHERE invited=1'),confirmed:count('SELECT count(*) n FROM members WHERE confirmed=1')})
   }
   if(['/api/admin/members','/api/admin/members.csv'].includes(p)&&method==='GET'){
    const [where,args]=segmentFilter(text(u.searchParams.get('segment'),40),text(u.searchParams.get('q'),100).toLowerCase());const total=count('SELECT count(*) n FROM members'+where,...args);
    if(p.endsWith('.csv')){const csvCell=x=>'"'+String(x??'').replace(/^[\s\uFEFF]*[=+@\-\t\r]/,m=>"'"+m).replaceAll('"','""')+'"';const keys=['id','email','name','device','code','referralCount','createdAt','invited','consent','unsubscribed','confirmed','source'];const rows=all('SELECT * FROM members'+where+' ORDER BY created_at DESC',...args).map(adminMember);return send(res,200,keys.join(',')+'\r\n'+rows.map(r=>keys.map(k=>csvCell(r[k])).join(',')).join('\r\n'),'text/csv; charset=utf-8',{'Content-Disposition':'attachment; filename="swipe-wipe-members.csv"'})}
    const limit=Math.max(1,Math.min(100,Number(u.searchParams.get('limit'))||50)),offset=Math.max(0,Math.min(1000000,Number(u.searchParams.get('offset'))||0));return json(res,200,{members:all('SELECT * FROM members'+where+' ORDER BY created_at DESC LIMIT ? OFFSET ?',...args,limit|0,offset|0).map(adminMember),total})
   }
   if(p==='/api/admin/member'&&method==='GET'){const m=get('SELECT * FROM members WHERE id=?',text(u.searchParams.get('id'),100));return m?json(res,200,{member:adminMember(m)}):fail(res,404,'Member not found')}
   if(p==='/api/admin/member'&&method==='POST'){
    const b=await body(req),m=get('SELECT * FROM members WHERE id=?',text(b.id,100));if(!m)return fail(res,404,'Member not found');
    if(b.action==='delete')run('DELETE FROM members WHERE id=?',m.id);
    else if(b.action==='uninvite')run('UPDATE members SET invited=0 WHERE id=?',m.id);
    else if(b.action==='mark_invited')run('UPDATE members SET invited=1 WHERE id=?',m.id);
    else if(b.action==='invite'){if(m.unsubscribed||!m.confirmed)return fail(res,409,'Member not subscribed or confirmed');if(!m.invited)outbox(m,'invitation','Your Swipe Wipe early access invitation','You have been selected for planned early access. Further instructions will be supplied by the operator.');run('UPDATE members SET invited=1 WHERE id=?',m.id)}
    else return fail(res,400,'Unknown action');
    return json(res,200,{ok:true,emailDelivery:'DEV_NOT_SENT'})
   }
   if(p==='/api/admin/campaign'&&method==='POST'){
    const b=await body(req);if(!['launch','invitation'].includes(b.kind))return fail(res,400,'Invalid campaign');
    const [where,args]=segmentFilter(text(b.segment,40),'');
    const rows=all('SELECT * FROM members'+where+(where?' AND ':' WHERE ')+'confirmed=1 AND unsubscribed=0',...args);
    let queued=0;for(const m of rows){if(get('SELECT id FROM outbox WHERE member=? AND kind=?',m.id,b.kind))continue;outbox(m,b.kind,b.kind==='launch'?'Swipe Wipe launch update':'Swipe Wipe early access invitation','A planned launch update is available. The operator will provide release details when ready.');queued++;if(b.kind==='invitation')run('UPDATE members SET invited=1 WHERE id=?',m.id)}
    return json(res,200,{ok:true,queued,eligible:rows.length,emailDelivery:'DEV_NOT_SENT'})
   }
   if(p==='/api/admin/outbox'&&method==='GET')return json(res,200,{pending:count("SELECT count(*) n FROM outbox WHERE status='DEV_NOT_SENT'"),mode:'development',delivered:0});
   if(p==='/api/admin/config'&&method==='GET')return json(res,200,{config,milestones});
   if(p==='/api/admin/config'&&method==='POST'){const b=await body(req);const next=normalizeConfig(b.config||{}),ms=normalizeMilestones(b.milestones||milestones);db.exec('BEGIN IMMEDIATE');try{run('INSERT OR REPLACE INTO settings VALUES(?,?)','config',JSON.stringify(next));run('INSERT OR REPLACE INTO settings VALUES(?,?)','milestones',JSON.stringify(ms));db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}config=next;milestones=ms;return json(res,200,{ok:true,config,milestones})}
  }
  if(method==='GET'&&/^\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)$/.test(p))return serveFile(res,join(ROOT,'public',p.slice(1)));
  if(method==='GET'&&/^\/assets\/[a-zA-Z0-9_.-]+$/.test(p))return serveFile(res,join(ROOT,'public',p.slice(1)));
  return fail(res,404,'Not found');
 }catch(e){if(!res.headersSent)fail(res,e.status||400,e.status?e.message:e instanceof SyntaxError?'Invalid JSON':e.message==='Invalid segment'?e.message:'Request could not be completed.');else res.end();if(!(e instanceof SyntaxError))console.error('Request failed:',e.code||e.name)}
});
server.requestTimeout=10000;server.headersTimeout=10000;server.maxHeadersCount=40;
run('DELETE FROM tokens WHERE expires<?',now());run('DELETE FROM analytics WHERE ts<?',now()-90*day);
server.listen(PORT,HOST,()=>console.log('Swipe Wipe waitlist listening on '+HOST+':'+server.address().port+' | email: DEV OUTBOX ONLY'));
const shut=()=>server.close(()=>{db.close();process.exit(0)});process.on('SIGTERM',shut);process.on('SIGINT',shut);
