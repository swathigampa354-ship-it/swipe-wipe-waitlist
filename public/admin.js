'use strict';
const $=id=>document.getElementById(id);
const state={csrf:'',offset:0,total:0,config:null,section:'overview',countRequest:0,membersRequest:0};
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);if(className)node.className=className;return node;};
const format=n=>Number.isFinite(Number(n))?Number(n).toLocaleString():'—';
const date=value=>{const d=new Date(value);return isNaN(d.getTime())?'—':d.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'});};
function note(message='',error=false,id='notice'){$(id).textContent=message;$(id).classList.toggle('error',error);}
async function api(path,{method='GET',body}={}){
 const headers={Accept:'application/json'};
 if(method!=='GET'){headers['Content-Type']='application/json';if(state.csrf)headers['X-CSRF']=state.csrf;}
 const response=await fetch(path,{method,headers,credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{body:JSON.stringify(body)})});
 let data;try{data=await response.json();}catch{throw Error('Server returned an invalid response.');}
 if(response.status===401&&path==='/api/admin/me')return {authenticated:false};
 if(response.status===401&&path!=='/api/admin/login'){showLogin();throw Error('Session expired. Sign in again.');}
 if(!response.ok||data.ok===false)throw Error(data.error?.message||data.message||data.error||'Request failed.');
 return data;
}
function showLogin(){state.csrf='';state.config=null;$('workspace').hidden=true;$('logout').hidden=true;$('login').hidden=false;$('password').value='';$('password').focus();}
function signedIn(csrf){state.csrf=csrf;$('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;switchSection('overview');refreshOutbox();}
async function restore(){try{const me=await api('/api/admin/me');if(me.authenticated&&me.csrf)signedIn(me.csrf);else showLogin();}catch(e){showLogin();note(e.message,true,'login-status');}}
$('login-form').addEventListener('submit',async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;note('Signing in…',false,'login-status');
 try{const result=await api('/api/admin/login',{method:'POST',body:{password:$('password').value}});$('password').value='';const session=result.csrf?result:await api('/api/admin/me');if(!session.csrf)throw Error('Authentication could not be confirmed.');note('',false,'login-status');signedIn(session.csrf);}catch(e){note(e.message,true,'login-status');}finally{button.disabled=false;}
});
$('logout').addEventListener('click',async()=>{try{await api('/api/admin/logout',{method:'POST',body:{}});showLogin();note('Signed out.',false,'login-status');}catch(e){note('Sign out failed. '+e.message,true);}});
function stat(label,value){const node=el('article',undefined,'stat');node.append(el('strong',format(value)),el('span',label));return node;}
function listRow(label,value){const node=el('div',undefined,'list-row');node.append(el('span',label),el('strong',value));return node;}
function meters(container,items){
 container.replaceChildren();const max=Math.max(1,...items.map(item=>Number(item.count)||0));
 for(const item of items){const row=listRow(item.label,format(item.count));const meter=el('div',undefined,'meter');const bar=el('span');bar.style.width=Math.max(0,Math.min(100,100*(Number(item.count)||0)/max))+'%';meter.append(bar);container.append(row,meter);}
 if(!items.length)container.append(el('p','No data yet.'));
}
async function refreshStats(){const s=await api('/api/admin/stats');$('stats').replaceChildren(...[['Total members',s.total],['Joined today',s.today],['Last 7 days',s.week],['Subscribed',s.subscribed],['Invited',s.invited]].map(([a,b])=>stat(a,b)));
 meters($('devices'),Object.entries(s.devices||{}).map(([label,count])=>({label,count})));
 const r=s.referrals||{};let conversion=Number(r.conversion)*100;if(!Number.isFinite(conversion))conversion=r.visits?100*r.signups/r.visits:0;
 $('referrals').replaceChildren(listRow('Referral-link visits',format(r.visits||0)),listRow('Valid referral signups',format(r.signups||0)),listRow('Conversion',r.analyticsEnabled===false?'Analytics disabled':Number(conversion).toFixed(1)+'%'));
 meters($('sources'),(s.topSources||[]).map(item=>({label:item.source||'Direct',count:item.count})));
}
async function refreshOutbox(){try{const outbox=await api('/api/admin/outbox');$('outbox').textContent='Development outbox · '+format(outbox.pending||0)+' pending · not sent';}catch{$('outbox').textContent='Development outbox · delivery not configured';}}
function membersQuery({offset=state.offset,limit=50,segment=$('segment').value,q=$('query').value.trim()}={}){return new URLSearchParams({offset,limit,segment,q});}
function memberStatus(member){return member.unsubscribed?'Unsubscribed':member.confirmed===false?'Pending confirmation':member.invited?'Invited':member.consent?'Subscribed':'Not subscribed';}
async function loadMembers(){const seq=++state.membersRequest;const search=membersQuery();$('csv').href='/api/admin/members.csv?'+new URLSearchParams({segment:$('segment').value,q:$('query').value.trim()});$('member-total').textContent='Loading members…';const data=await api('/api/admin/members?'+search);if(seq!==state.membersRequest)return;state.total=Number(data.total)||0;$('member-total').textContent=format(state.total)+' matching members';$('member-rows').replaceChildren();
 for(const member of data.members||[]){
  const tr=el('tr');const who=el('td');who.append(el('strong',member.name||'No name'),el('small',member.email||'—'));tr.append(who,el('td',member.device||'Unknown'),el('td',format(member.referralCount||0)));const status=el('td');status.append(el('span',memberStatus(member),'badge '+(member.unsubscribed?'badge-muted':'')));tr.append(status,el('td',date(member.createdAt)));const actions=el('td');const button=el('button','Details');button.type='button';button.addEventListener('click',()=>loadMember(member.id).catch(e=>note(e.message,true)));actions.append(button);tr.append(actions);$('member-rows').append(tr);
 }
 if(!data.members?.length){const tr=el('tr'),td=el('td','No matching members.');td.colSpan=6;tr.append(td);$('member-rows').append(tr);}
 $('prev').disabled=state.offset===0;$('next').disabled=state.offset+50>=state.total;$('page-label').textContent=state.total?('Showing '+format(state.offset+1)+'–'+format(Math.min(state.total,state.offset+50))):'No results';
}
async function loadMember(id){const data=await api('/api/admin/member?'+new URLSearchParams({id}));const m=data.member;$('member-detail').hidden=false;$('details').replaceChildren();for(const [label,value] of [['Email',m.email],['Name',m.name],['Device',m.device],['Status',memberStatus(m)],['Joined',date(m.createdAt)],['Referral code',m.code],['Referral count',m.referralCount],['UTM source',m.source]]){$('details').append(el('dt',label),el('dd',value??'—'));}
 $('member-actions').replaceChildren();for(const [action,label] of [['invite','Queue invitation'],['mark_invited','Mark invited'],['uninvite','Unmark invited'],['delete','Delete member']]){const b=el('button',label,action==='delete'?'danger':'');b.type='button';b.disabled=(action==='invite'&&(!m.consent||!m.confirmed||m.unsubscribed))||(action==='mark_invited'&&!!m.invited)||(action==='uninvite'&&!m.invited);b.addEventListener('click',async()=>{const question=action==='delete'?'Permanently delete this member and their personal data?':action==='invite'?'Queue one invitation in the local development outbox? No email will be sent.':label+'?';if(!confirm(question))return;b.disabled=true;try{await api('/api/admin/member',{method:'POST',body:{id,action}});note(action==='invite'?'Invitation queued locally; not sent.':'Member updated.');if(action==='delete')$('member-detail').hidden=true;else await loadMember(id);await loadMembers();await refreshOutbox();}catch(e){note(e.message,true);b.disabled=false;}});$('member-actions').append(b);}
 $('member-detail').scrollIntoView({block:'nearest',behavior:'auto'});
}
$('search-form').addEventListener('submit',e=>{e.preventDefault();state.offset=0;loadMembers().catch(e=>note(e.message,true));});
$('prev').addEventListener('click',()=>{state.offset=Math.max(0,state.offset-50);loadMembers().catch(e=>note(e.message,true));});
$('next').addEventListener('click',()=>{state.offset+=50;loadMembers().catch(e=>note(e.message,true));});
$('close-detail').addEventListener('click',()=>{$('member-detail').hidden=true;});
const configText=['siteName','launchLabel','heroHeadline','heroSubtitle','publicUrl','privacyText','termsText'],checks=['analyticsEnabled','doubleOptIn','legalReviewed'],socials=['instagram','x','youtube','facebook'];
function addMilestone(value={count:'',label:''}){const row=el('div',undefined,'milestone');const count=el('input');count.type='number';count.min='1';count.max='100000';count.required=true;count.value=value.count??'';count.className='milestone-count';const label=el('input');label.type='text';label.maxLength=100;label.required=true;label.value=value.label??'';label.className='milestone-label';const n=el('label','Count'),l=el('label','Benefit');n.append(count);l.append(label);const remove=el('button','Remove');remove.type='button';remove.addEventListener('click',()=>row.remove());row.append(n,l,remove);$('milestones').append(row);}
$('add-milestone').addEventListener('click',()=>addMilestone());
async function loadConfig(){const data=await api('/api/admin/config');state.config=data.config||{};for(const field of configText)$(field).value=state.config[field]??'';for(const field of checks)$(field).checked=!!state.config[field];for(const field of socials)$(field).value=state.config.socials?.[field]||'';$('referralExpiresDays').value=state.config.referralExpiresDays||365;$('milestones').replaceChildren();for(const item of data.milestones||[])addMilestone(item);}
$('config-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button[type=submit]');button.disabled=true;try{const config={...state.config,socials:{...state.config?.socials},referralExpiresDays:Number($('referralExpiresDays').value)};for(const field of configText)config[field]=$(field).value.trim();for(const field of checks)config[field]=$(field).checked;for(const field of socials)config.socials[field]=$(field).value.trim();const origin=new URL(config.publicUrl);if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Public URL must be a clean HTTP(S) origin without credentials or paths.');for(const value of socials.map(k=>config.socials[k]).filter(Boolean)){const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password)throw Error('Social links must use HTTPS and contain no credentials.');}
 const milestones=[...$('milestones').querySelectorAll('.milestone')].map(row=>({count:Number(row.querySelector('.milestone-count').value),label:row.querySelector('.milestone-label').value.trim()})).sort((a,b)=>a.count-b.count);if(!milestones.length||milestones.length>12||milestones.some((m,i)=>!Number.isInteger(m.count)||m.count<1||!m.label||(i&&m.count===milestones[i-1].count)))throw Error('Enter at least one valid, unique milestone count.');
 await api('/api/admin/config',{method:'POST',body:{config,milestones}});note('Settings saved successfully.');await loadConfig();}catch(e){note(e.message,true);}finally{button.disabled=false;}});
async function eligibleCount(){const request=++state.countRequest,segment=$('campaign-segment').value;let total=0,offset=0,eligible=0;
 $('recipient-count').textContent='Calculating eligible recipients…';
 do{const data=await api('/api/admin/members?'+membersQuery({segment,offset,limit:50,q:''}));if(request!==state.countRequest)return null;total=Number(data.total)||0;const members=data.members||[];eligible+=members.filter(m=>m.consent&&m.confirmed&&!m.unsubscribed).length;if(!members.length)break;offset+=members.length;}while(offset<total);
 $('recipient-count').textContent=format(eligible)+' currently eligible subscribed recipients in this segment.';return eligible;}
$('campaign-segment').addEventListener('change',()=>eligibleCount().catch(e=>note(e.message,true)));
$('campaign-form').addEventListener('submit',async e=>{e.preventDefault();const button=e.currentTarget.querySelector('button');button.disabled=true;try{const segment=$('campaign-segment').value,kind=$('campaign-kind').value,count=await eligibleCount();if(count===null||count===0){note('No eligible recipients found.');return;}if(!confirm('Queue '+kind+' messages for '+format(count)+' eligible recipients? This creates local outbox items only; no email will be sent.'))return;const result=await api('/api/admin/campaign',{method:'POST',body:{segment,kind}});note('Development outbox preparation complete'+(result.queued!==undefined?' ('+format(result.queued)+' queued)':'')+'. No email sent.');await refreshOutbox();}catch(e){note(e.message,true);}finally{button.disabled=false;}});
async function switchSection(name){state.section=name;note();for(const b of document.querySelectorAll('.nav-button'))b.setAttribute('aria-pressed',String(b.dataset.section===name));for(const view of document.querySelectorAll('.view'))view.hidden=view.id!==name;try{if(name==='overview')await refreshStats();if(name==='members'){state.offset=0;await loadMembers();}if(name==='settings')await loadConfig();if(name==='campaigns')await eligibleCount();}catch(e){note(e.message,true);}}
for(const button of document.querySelectorAll('.nav-button'))button.addEventListener('click',()=>switchSection(button.dataset.section));
restore();
