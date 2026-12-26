/**
 * Generate an intentionally non-transactional static customer preview.
 * Source is untouched; only preview/ is replaced, and no backend/admin/data
 * files are copied. Run locally, then deploy only preview/ when authorized.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=join(root,'public');
const output=join(root,'preview');
const notice='Interactive preview only. Signup and sign-in are unavailable; this preview does not collect your email or submit your information.';
const uniqueMarker='swipe-wipe-static-preview-v1';
function expectReplace(content, pattern, replacement, label) {
 let changed=false;
 const result=content.replace(pattern,(...args)=>{
  changed=true;
  return typeof replacement==='function'?replacement(...args):replacement;
 });
 if(!changed)throw Error('Static preview adaptation needs updating: '+label);
 return result;
}
function relativePath(path) {
 if(path==='/')return './index.html';
 if(path==='/privacy')return './privacy.html';
 if(path==='/terms')return './terms.html';
 if(path.startsWith('/assets/'))return '.'+path;
 if(/^\/[a-z0-9_-]+\.(?:css|js)$/i.test(path))return '.'+path;
 // No server routes should remain clickable in customer preview.
 throw Error('Unexpected root-relative customer URL: '+path);
}
let html=readFileSync(join(source,'index.html'),'utf8');
html=expectReplace(html,/<html\b([^>]*)>/i,(_,attrs)=>'<html'+attrs+' data-preview="true">','preview document mode');
// Make metadata and links valid at a project subdirectory or on disk.
html=html.replace(/\b(href|src|content|poster)="(\/(?!\/)[^"]*)"/g,(_,attribute,path)=>attribute+'="'+relativePath(path)+'"');
html=html.replace(/<meta name="description" content="[^"]*">/i,'<meta name="description" content="Swipe Wipe product concept: explore photo-cleanup interactions. Static preview; signup is not available.">');
html=html.replace(/<meta property="og:description" content="[^"]*">/i,'<meta property="og:description" content="Explore a planned privacy-first camera roll cleanup concept. Static, non-transactional preview.">');
html=html.replace(/<link rel="canonical" href="[^"]*">/i,'<link rel="canonical" href="https://swathigampa354-ship-it.github.io/swipe-wipe-waitlist/">');
html=html.replace(/<meta property="og:image" content="[^"]*">/i,'<meta property="og:image" content="https://swathigampa354-ship-it.github.io/swipe-wipe-waitlist/assets/social.png">');
html=html.replace(/<title>[^<]*<\/title>/i,'<title>Swipe Wipe — Interactive product preview</title>');
html=html.replace(/<meta name="robots"[^>]*>/ig,'');
html=html.replace(/<\/head>/i,'<meta name="robots" content="noindex,nofollow">\n<link rel="stylesheet" href="./preview.css">\n</head>');
html=expectReplace(html,/<body\b[^>]*>/i,m=>m+'\n<div class="preview-disclosure" role="note">PRODUCT PREVIEW <span>Interactive concept only · no live signups</span></div>','preview disclosure');
html=expectReplace(html,/<([a-z][\w-]*)\b([^>]*\bid="launch-label"[^>]*)>[\s\S]*?<\/\1>/i,(_,tag,attrs)=>'<'+tag+attrs+'>Interactive concept · Preview only</'+tag+'>','launch status');

// All #join links scroll to the clearly marked non-transactional area. No live
// conversion language remains on these navigation or promotional actions.
html=html.replace(/<a\b([^>]*\bhref="#join"[^>]*)>[\s\S]*?<\/a>/gi,(_,attrs)=>'<a'+attrs+'>Preview waitlist <span aria-hidden="true">↗</span></a>');
for(const id of ['signup-form','access-form']){
 html=expectReplace(html,new RegExp('<form\\b([^>]*\\bid="'+id+'"[^>]*)>([\\s\\S]*?)<\\/form>','i'),(_,attrs,body)=>{
  // Disable controls in markup (works without JS and disallows keyboard entry,
  // consent or submit). JS also intercepts all programmatic submits.
  let disabled=body.replace(/<(input|select|button)\b([^>]*)>/gi,(_,tag,rest)=>'<'+tag+rest.replace(/\sdisabled(?:="[^"]*")?/gi,'')+' disabled>');
  disabled=disabled.replace(/(<button\b[^>]*\bid="submit-signup"[^>]*>)[\s\S]*?(<\/button>)/i,'$1Signup unavailable$2');
  if(id==='access-form') disabled=disabled.replace(/(<button\b[^>]*>)[\s\S]*?(<\/button>)/i,'$1Sign-in unavailable$2');
  attrs=attrs.replace(/\saction="[^"]*"/gi,'').replace(/\smethod="[^"]*"/gi,'');
  return '<form'+attrs+' method="post" data-preview-disabled="true" aria-disabled="true">'+disabled+'</form>';
 },'disable '+id);
}
html=expectReplace(html,/<button\b([^>]*\bid="access-toggle"[^>]*)>[\s\S]*?<\/button>/i,(_,attrs)=>'<button'+attrs.replace(/\sdisabled(?:="[^"]*")?/gi,'')+' disabled>Sign-in unavailable</button>','disable access toggle');
html=expectReplace(html,/<([a-z][\w-]*)\b([^>]*\bid="form-status"[^>]*)>[\s\S]*?<\/\1>/i,(_,tag,attrs)=>'<'+tag+attrs+'>'+notice+'</'+tag+'>','visible signup notice');
html=expectReplace(html,/<([a-z][\w-]*)\b([^>]*\bid="public-milestones"[^>]*)>[\s\S]*?<\/\1>/i,(_,tag,attrs)=>'<'+tag+attrs+'><p>Referral milestones are a planned feature, not available in this preview.</p></'+tag+'>','no fake referral milestones');
html=html.replace(/(<noscript>)[\s\S]*?(<\/noscript>)/i,'$1<p class="notice">This product preview does not accept signups. Enable JavaScript for the interactive demo.</p>$2');
html=html.replace(/<a\b[^>]*\bhref="[^"]*admin[^"]*"[^>]*>[\s\S]*?<\/a>/gi,'');
html=html.replace(/(<h2\b[^>]*\bid="join-heading"[^>]*>)[\s\S]*?(<\/h2>)/i,'$1See the signup<br><em>concept.</em>$2');
html=html.replace(/Be first in line for the planned app\. No payment, no gallery access\./g,'This is how early access could look. Registration is disabled for this review build.');
html=html.replace(/Join the waitlist to unlock a personal referral link\./g,'A personal referral link is planned for the live waitlist.');
html=html.replace(/You can register iPhone interest in the waitlist\./g,'iPhone interest registration is planned for the live waitlist.');
html=html.replace(/After joining, you'll receive a unique personal link\./g,'A unique personal link is planned for each eligible live signup.');
html=html.replace(/Be among the first to hear when Swipe Wipe is ready\./g,'Explore the product concept here. Live registration is not enabled.');
html=html.replace(/Joining the waitlist is free\./g,'Joining the planned waitlist is intended to be free; this preview cannot register you.');
// Additional deny-by-default policy: in addition to JS guards, this static
// copy disallows form posts and network fetches. Its sole requests are local
// styles, scripts, and images, including file:// offline use.
html=html.replace(/<\/head>/i,'<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; form-action \'none\'; object-src \'none\'; base-uri \'none\'">\n</head>');

let js=readFileSync(join(source,'app.js'),'utf8');
js=expectReplace(js,/function track\([^)]*\)\s*\{/,m=>m+'\n  return; // Static product preview: no analytics.','analytics hard disable');
js=expectReplace(js,/async function request\([^\n]*\)\s*\{/,m=>m+'\n  throw new Error("Static product preview: live service unavailable.");','API hard disable');
js=expectReplace(js,/loadConfig\(\)\.then\(refreshMe\)\s*;?/,'/* Preview: no live configuration or session lookup. */','live startup bypass');
js=js.replace(/if\s*\(ref\)\s*byId\("referral-note"\)\.hidden=false;/,'/* Preview: no referral activation. */');
js=js.replace(/(["'])\/assets\//g,'$1./assets/');
// Guard submit handlers before inspecting a single input value.
for(const id of ['signup-form','access-form']){
 const pattern=new RegExp('byId\\("'+id+'"\\)\\.addEventListener\\("submit",\\s*async\\s*event\\s*=>\\s*\\{');
 js=expectReplace(js,pattern,m=>m+'\n  event.preventDefault(); return; // Static preview intentionally has no signup.','no submit '+id);
}
// Form controls are disabled before listeners and still disabled if direct
// synthetic events attempt to invoke them.
js=expectReplace(js,/byId\("access-toggle"\)\.addEventListener\("click",\s*\(\)\s*=>\s*\{/,m=>m+'\n  return; // Static preview.','no access toggle');
js=js.replace(/(if\(a\.hash==="#join"\))[^;]+;/,'/* Preview: informational jump only. */');

const previewCss=`
/* Generated preview-only disclosure; no live form. */
.preview-disclosure{position:relative;z-index:999;background:#e9e6dc;color:#554a40;text-align:center;padding:9px 16px;font:700 11px/1.45 system-ui,sans-serif;letter-spacing:.09em;border-bottom:1px solid #d9d2c4}
.preview-disclosure span{color:#554a40;letter-spacing:0;margin-left:12px;font-weight:500}
html[data-preview=true] [data-preview-disabled=true] :is(input,select,button),html[data-preview=true] #access-toggle{opacity:.57;cursor:not-allowed}
html[data-preview=true] #form-status{color:inherit!important;display:block!important;font-weight:600;line-height:1.55}
html[data-preview=true] #access-form,html[data-preview=true] #member-dashboard,html[data-preview=true] #referral-note{display:none!important}
html[data-preview=true] .preview-legal{min-height:100vh;max-width:760px;margin:0 auto;padding:clamp(20px,6vw,80px);font-family:system-ui,sans-serif}
html[data-preview=true] .preview-legal h1{font:700 clamp(32px,7vw,62px)/1.1 system-ui,sans-serif;letter-spacing:-.04em;margin-block:1.2em .5em}
html[data-preview=true] .preview-legal p{margin-block:1em;line-height:1.7}
@media(max-width:420px){.preview-disclosure span{display:block;margin-left:0}}
`;
function legal(kind,body){
 return `<!doctype html><html lang="en" data-preview="true"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'"><title>Draft ${kind} · Swipe Wipe</title><link rel="stylesheet" href="./styles.css"><link rel="stylesheet" href="./preview.css"></head><body><main class="preview-legal"><a href="./index.html">← Return to product preview</a><p><strong>DRAFT · NOT AN EFFECTIVE LEGAL POLICY</strong></p><h1>${kind}</h1>${body}<p>No live signup is available in this static review build. Final terms and privacy details must be approved before any live launch.</p></main></body></html>`;
}
const marker=join(output,'.swipe-preview-generated');
if(existsSync(output)){
 if(!existsSync(marker)||readFileSync(marker,'utf8').trim()!==uniqueMarker)throw Error('Refusing to replace a preview/ directory not created by this generator.');
 rmSync(output,{recursive:true,force:true});
}
mkdirSync(output,{recursive:true});
writeFileSync(marker,uniqueMarker+'\n');
writeFileSync(join(output,'index.html'),html);
writeFileSync(join(output,'app.js'),js);
writeFileSync(join(output,'preview.css'),previewCss);
for(const file of readdirSync(source,{withFileTypes:true})){
 if(file.isFile()&&file.name.endsWith('.css')&&!/^admin/i.test(file.name)){
  const css=readFileSync(join(source,file.name),'utf8').replace(/url\((["']?)\/assets\//g,'url($1./assets/');
  writeFileSync(join(output,file.name),css);
 }
}
cpSync(join(source,'assets'),join(output,'assets'),{recursive:true});
writeFileSync(join(output,'.nojekyll'),'');
writeFileSync(join(output,'privacy.html'),legal('Privacy notice','<p>This preview does not request, upload, or delete photos or videos, and it does not submit waitlist or sign-in information. It contains sample imagery and may keep a local theme preference in your browser. A released app and a live waitlist will need their own verified privacy documentation and contact details.</p>'));
writeFileSync(join(output,'terms.html'),legal('Terms of use','<p>The product screenshots and gestures are a concept demonstration. Product features, availability, platform support and launch timing are planned and may change. No signup, payment, referral reward or access entitlement is offered through this preview.</p>'));
// Version changed frontend resources to prevent browsers mixing an older
// cached theme with the new HTML after a Pages deployment.
for(const name of ['index.html','privacy.html','terms.html']){
 const path=join(output,name);
 const content=readFileSync(path,'utf8').replace(/((?:href|src)="\.\/(?:styles\.css|preview\.css|app\.js|assets\/favicon\.svg))"/g,'$1?v=editorial-20261226"');
 writeFileSync(path,content);
}
const check=spawnSync(process.execPath,['--check',join(output,'app.js')],{encoding:'utf8'});
if(check.status!==0)throw Error('Preview script verification failed: '+check.stderr);
console.log('Generated static preview/ (customer files only, no API or live signup).');
