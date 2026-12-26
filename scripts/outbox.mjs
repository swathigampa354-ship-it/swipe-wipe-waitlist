// Read-only inspection, intentionally local. Does not send mail.
// Without --id displays only subject/kind/time; no email address or bearer links.
import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
if(existsSync('.env'))process.loadEnvFile('.env');
const db=new DatabaseSync(process.env.DB_PATH||'./data/waitlist.sqlite',{readOnly:true});
const args=process.argv.slice(2),id=args[0]==='--id'?Number(args[1]):null;
if(Number.isInteger(id)&&id>0){
  if(args[2]!=='--show-private'){console.error('Private recipient and one-time links require explicit --show-private. Do not share stdout.');process.exit(1)}
  console.log(JSON.stringify(db.prepare('SELECT * FROM outbox WHERE id=?').get(id)||{},null,2));
}else console.table(db.prepare('SELECT id,kind,subject,status,datetime(created_at/1000,\'unixepoch\') created FROM outbox ORDER BY id DESC LIMIT 100').all());
db.close();
