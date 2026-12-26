import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {dispatch,sendResend} from '../scripts/email-delivery.mjs';
test('Resend adapter submits correct payload using injected fake transport, never external network',async()=>{
 const id=await sendResend({from:'demo@example.test',to:'someone@example.test',subject:'test',body:'test body',key:'idempotent-test',apiKey:'synthetic'},async(url,options)=>{
 assert.equal(url,'https://api.resend.com/emails');assert.equal(options.headers.Authorization,'Bearer synthetic');assert.equal(options.headers['Idempotency-Key'],'idempotent-test');assert.deepEqual(JSON.parse(options.body).to,['someone@example.test']);return {ok:true,json:async()=>({id:'mock-ack'})};
 });assert.equal(id,'mock-ack');
});
test('Outbox dispatch honors consent/unsubscribe, accepts only acknowledged messages, isolates ambiguous failures and avoids resend',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
 db.exec("CREATE TABLE members(id TEXT PRIMARY KEY,confirmed INTEGER,consent INTEGER,unsubscribed INTEGER); CREATE TABLE outbox(id INTEGER PRIMARY KEY,member TEXT,kind TEXT,to_email TEXT,subject TEXT,body TEXT,created_at INTEGER,status TEXT); INSERT INTO members VALUES('a',1,1,0),('b',1,1,1),('c',0,1,0); INSERT INTO outbox VALUES(1,'a','confirmation','one@example.test','first','body',1,'DEV_NOT_SENT'),(2,'b','launch','two@example.test','second','body',2,'DEV_NOT_SENT'),(3,'c','launch','three@example.test','third','body',3,'DEV_NOT_SENT'),(4,'c','double_opt_in','three@example.test','confirm','body',4,'DEV_NOT_SENT'),(5,'a','access','one@example.test','failed','body',5,'DEV_NOT_SENT')");
 let calls=0;const opts={from:'demo@example.test',apiKey:'synthetic',secret:'test-secret-not-real-key',max:10,fetcher:async(u,o)=>{calls++;if(JSON.parse(o.body).subject==='failed')throw Error('simulated timeout');return {ok:true,json:async()=>({id:'fake-'+calls})}}};
 assert.deepEqual(await dispatch(db,opts),{accepted:2,suppressed:2,review:1});assert.equal(calls,3);
 assert.deepEqual(db.prepare('SELECT status FROM outbox ORDER BY id').all().map(x=>x.status),['PROVIDER_ACCEPTED','SUPPRESSED','SUPPRESSED','PROVIDER_ACCEPTED','REVIEW_REQUIRED']);
 assert.deepEqual(await dispatch(db,opts),{accepted:0,suppressed:0,review:0});assert.equal(calls,3);
 }finally{db.close()}
});
