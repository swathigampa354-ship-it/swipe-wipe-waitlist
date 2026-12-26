// Generates secrets locally without printing them, and refuses to overwrite .env.
import {randomBytes} from 'node:crypto';
import {existsSync,writeFileSync} from 'node:fs';
if(existsSync('.env')){console.log('.env already exists; preserved.');process.exit(0)}
const rand=n=>randomBytes(n).toString('base64url');
writeFileSync('.env','ADMIN_PASSWORD='+rand(24)+'\nAPP_SECRET='+rand(32)+'\nHOST=127.0.0.1\nPORT=8080\nPUBLIC_URL=http://127.0.0.1:8080\nDB_PATH=./data/waitlist.sqlite\nPRODUCTION=0\nDOUBLE_OPT_IN=0\n',{mode:0o600,flag:'wx'});
console.log('Created private .env. Open locally to retrieve ADMIN_PASSWORD; do not share or commit it.');
