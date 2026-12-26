import {cpSync,mkdirSync,readFileSync,existsSync,rmSync,writeFileSync,statSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const files=['server.mjs','package.json','.env.example','.gitignore','README.md','LICENSE','SECURITY.md','public','scripts','docs','tests'];
for(const f of files){if(!existsSync(f))throw Error('Missing release file: '+f)}
for(const file of ['server.mjs','public/app.js','public/admin.js']){const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(result.status!==0)process.exit(1)}
// Own generated dist only; preserve source and runtime data.
if(existsSync('dist'))rmSync('dist',{recursive:true,force:true});
mkdirSync('dist');
for(const f of files)cpSync(f,join('dist',f),{recursive:true});
const walk=(d)=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);
const artifacts=walk('dist').filter(f=>statSync(f).isFile()).sort();
const manifest=artifacts.map(f=>createHash('sha256').update(readFileSync(f)).digest('hex')+'  '+f.slice(5)).join('\n')+'\n';
writeFileSync('dist/SHA256SUMS.txt',manifest);
console.log('Build completed: '+artifacts.length+' source/assets/test/doc files in dist (no data, secrets or dependencies).');
