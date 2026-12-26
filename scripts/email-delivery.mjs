// Default: dry run. No outbound network call unless the operator deliberately runs
// --deliver with production HTTPS, reviewed legal text, verified sender and configured key.
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const endpoint='https://api.resend.com/emails';
export async function sendResend({from,to,subject,body,key,apiKey},fetcher=fetch){
 const response=await fetcher(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from,to:[to],subject,text:body})});
 if(!response.ok)throw Error('Provider refused HTTP '+response.status);
 const val=await response.json();
 if(typeof val.id!=='string'||!val.id||val.id.length>128)throw Error('Provider acknowledgement missing');
 return val.id;
}
export function pending(db){return db.prepare("SELECT kind,count(*) AS pending FROM outbox WHERE status='DEV_NOT_SENT' GROUP BY kind ORDER BY kind").all()}
export async function dispatch(db,{from,apiKey,secret,max=10,fetcher=fetch}){
 if(!Number.isInteger(max)||max<1||max>25)throw Error('Limit must be 1–25');
 db.exec("CREATE TABLE IF NOT EXISTS mail_delivery(outbox_id INTEGER PRIMARY KEY REFERENCES outbox(id) ON DELETE CASCADE,provider_id TEXT,status TEXT NOT NULL,updated_at INTEGER NOT NULL)");
 const ids=db.prepare("SELECT id FROM outbox WHERE status='DEV_NOT_SENT' ORDER BY id LIMIT ?").all(max);
 const stats={accepted:0,suppressed:0,review:0};
 for(const {id} of ids){
  let row;
  db.exec('BEGIN IMMEDIATE');
  try{
   row=db.prepare("SELECT o.*,m.confirmed,m.consent,m.unsubscribed FROM outbox o JOIN members m ON m.id=o.member WHERE o.id=? AND o.status='DEV_NOT_SENT'").get(id);
   if(!row){db.exec('COMMIT');continue;}
   const access=row.kind==='access'||row.kind==='double_opt_in';
   if(!row.consent||row.unsubscribed||(!row.confirmed&&!access)){
    db.prepare("UPDATE outbox SET status='SUPPRESSED' WHERE id=?").run(id);db.exec('COMMIT');stats.suppressed++;continue;
   }
   db.prepare("UPDATE outbox SET status='SENDING' WHERE id=?").run(id);
   db.prepare("INSERT OR REPLACE INTO mail_delivery VALUES(?,NULL,'SENDING',?)").run(id,Date.now());
   db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}
  // One attempt only; unknown/failed results require operator review, never blind retries.
  try{
   const key=createHmac('sha256',secret).update('outbox:'+id+':'+row.created_at).digest('hex');
   const providerId=await sendResend({from,to:row.to_email,subject:row.subject,body:row.body,key,apiKey},fetcher);
   db.prepare("UPDATE outbox SET status='PROVIDER_ACCEPTED' WHERE id=? AND status='SENDING'").run(id);
   db.prepare("UPDATE mail_delivery SET status='PROVIDER_ACCEPTED',provider_id=?,updated_at=? WHERE outbox_id=?").run(providerId,Date.now(),id);
   stats.accepted++;
  }catch{
   db.prepare("UPDATE outbox SET status='REVIEW_REQUIRED' WHERE id=? AND status='SENDING'").run(id);
   db.prepare("UPDATE mail_delivery SET status='REVIEW_REQUIRED',updated_at=? WHERE outbox_id=?").run(Date.now(),id);
   stats.review++;
  }
 }
 return stats;
}
async function main(){
 if(existsSync('.env'))process.loadEnvFile('.env');
 const env=process.env, mode=env.EMAIL_DELIVERY||'development';
 const requested=process.argv.includes('--deliver');
 if(!requested||mode==='development'){
  const db=new DatabaseSync(env.DB_PATH||'./data/waitlist.sqlite',{readOnly:true});
  try{console.log(JSON.stringify({delivery:'development',sent:0,pending:pending(db)},null,2));}finally{db.close();}return;
 }
 if(mode!=='live'||env.EMAIL_PROVIDER!=='resend'||!env.EMAIL_API_KEY||!env.EMAIL_FROM||(!env.APP_SECRET||env.APP_SECRET.length<32)||env.PRODUCTION!=='1'||!env.PUBLIC_URL?.startsWith('https://')){
  throw Error('Live delivery refused: configure approved provider, production HTTPS, sender, key and secret first.');
 }
 const db=new DatabaseSync(env.DB_PATH||'./data/waitlist.sqlite');db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000');
 try{
  const cfg=JSON.parse(db.prepare("SELECT value FROM settings WHERE key='config'").get()?.value||'{}');
  if(cfg.legalReviewed!==true||(cfg.publicUrl&&cfg.publicUrl!==new URL(env.PUBLIC_URL).origin))throw Error('Live delivery refused: final legal review and correct origin required.');
  console.log(JSON.stringify(await dispatch(db,{from:env.EMAIL_FROM,apiKey:env.EMAIL_API_KEY,secret:env.APP_SECRET,max:Number(env.EMAIL_BATCH_LIMIT||10)})));
 }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=2});
