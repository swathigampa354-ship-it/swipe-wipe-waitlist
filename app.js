"use strict";
const byId = id => document.getElementById(id);
const params = new URLSearchParams(window.location.search);
const ref = params.get("ref") || "";
const utm = {};
for (const key of ["utm_source","utm_medium","utm_campaign","utm_content","utm_term"]) {
  if (params.has(key)) utm[key] = params.get(key).slice(0,120);
}
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let config = {}, milestones = [], member = null;
let analyticsReady = false;
const pendingAnalytics = [];
function track(event, source = "") {
  return; // Static product preview: no analytics.
  if (!analyticsReady) {
    if (pendingAnalytics.length < 20) pendingAnalytics.push([event,source]);
    return;
  }
  if (!config.analyticsEnabled) return;
  fetch("/api/analytics",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({event,source:String(source).slice(0,80),device:event==="device_selected"?source:undefined,utm}),keepalive:true}).catch(()=>{});
}
function status(element,message,kind="") {
  element.textContent = message;
  element.className = "form-status"+(kind ? " "+kind : "");
}
async function request(path,{method="GET",body,timeout=15000}={}) {
  throw new Error("Static product preview: live service unavailable.");
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), timeout);
  try {
    const response = await fetch(path,{method,headers:body ? {"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,credentials:"same-origin",cache:"no-store",signal:controller.signal});
    let data;
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) {
      const error = new Error(data.message || data.error || "The service returned an error. Please try again.");
      error.httpStatus = response.status;
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === "AbortError") throw new Error("This is taking longer than expected. Check your connection and try again; duplicate signups are prevented.");
    if (error instanceof TypeError) throw new Error("Unable to connect. Check your internet connection, then try again.");
    throw error;
  } finally { clearTimeout(timer); }
}
function safeLink(value) {
  try {const u=new URL(value,location.origin);return ["https:","http:"].includes(u.protocol)?u.href:null;} catch {return null;}
}
const themeButton = byId("theme-toggle");
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute("aria-pressed",String(theme === "dark"));
  themeButton.setAttribute("aria-label",theme === "dark"?"Switch to light mode":"Switch to dark mode");
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#101310" : "#f4f4ef";
}
let initialTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
try { initialTheme = localStorage.getItem("swipe-theme") || initialTheme; } catch {}
setTheme(initialTheme === "dark" ? "dark" : "light");
themeButton.addEventListener("click",()=>{
  const next = document.documentElement.dataset.theme==="dark"?"light":"dark";
  setTheme(next);
  try { localStorage.setItem("swipe-theme",next); } catch {}
});
byId("year").textContent=String(new Date().getFullYear());
/* Preview: no referral activation. */
for(const a of document.querySelectorAll("[data-cta]")) a.addEventListener("click",()=>{
  track("cta_click",a.dataset.cta);
  if(a.hash==="#join"&&!byId("email").disabled) setTimeout(()=>byId("email").focus({preventScroll:true}), reducedMotion.matches?0:450);
});
byId("signup-form").addEventListener("focusin",()=>track("form_start","waitlist"),{once:true});
byId("device").addEventListener("change",()=>track("device_selected",byId("device").value));
for(const detail of document.querySelectorAll(".faq-list details")) {
  detail.addEventListener("toggle",()=>{if(detail.open)track("faq_expand",detail.querySelector("summary").textContent)});
}
const publicMilestones=byId("public-milestones");
function renderPublicMilestones() {
  publicMilestones.replaceChildren();
  if(!milestones.length) {
    const message=document.createElement("p");
    message.textContent="Referral milestones will be announced when available.";
    publicMilestones.append(message);
    return;
  }
  for(const milestone of milestones) {
    const card=document.createElement("article"), num=document.createElement("strong"),label=document.createElement("span"),caption=document.createElement("small");
    num.textContent=String(milestone.count);label.textContent=milestone.label;caption.textContent=milestone.count===1?"Valid referral":"Valid referrals";
    card.append(num,label,caption);publicMilestones.append(card);
  }
}
async function loadConfig() {
  try {
    const data=await request("/api/config");
    config=data.config||{};
    milestones=Array.isArray(data.milestones)?data.milestones:[];
    if(config.launchLabel) byId("launch-label").textContent=config.launchLabel;
    // Default uses editorial emphasis; configured values are plain text, never HTML.
    if(config.heroHeadline && config.heroHeadline.replace(/[.!]$/,"")!=="Clean your camera roll one swipe at a time") byId("hero-headline").textContent=config.heroHeadline;
    if(config.heroSubtitle) byId("hero-subtitle").textContent=config.heroSubtitle;
    if(config.siteName) byId("footer-name").textContent=config.siteName;
    const social=byId("social-links"); social.replaceChildren();
    const names={instagram:"Instagram",tiktok:"TikTok",youtube:"YouTube",x:"X",facebook:"Facebook",threads:"Threads",reddit:"Reddit",telegram:"Telegram"};
    for(const [key,link] of Object.entries(config.socials||{})) {
      const url=link&&safeLink(link);
      if(!url||!names[key])continue;
      const el=document.createElement("a");el.textContent=names[key];el.href=url;el.target="_blank";el.rel="noopener noreferrer";social.append(el);
    }
    renderPublicMilestones();
  } catch { renderPublicMilestones(); }
  finally {
    analyticsReady=true;
    for(const [event,source] of pendingAnalytics.splice(0))track(event,source);
    track("page_view",location.pathname);
  }
}
function renderMember(data) {
  if(!data || !data.member) return false;
  member=data.member;
  if(Array.isArray(data.milestones)) milestones=data.milestones;
  renderPublicMilestones();
  const dash=byId("member-dashboard");dash.hidden=false;
  byId("member-heading").textContent=member.confirmed===false?"Confirm your email to join.":member.name?member.name+", you're on the list.":"You're on the list.";
  byId("member-description").textContent=member.confirmed===false?"Your request is pending email confirmation. The queue position and referral credit activate once your email is confirmed. Development messages are queued locally, not emailed.":"You are part of the early-access queue. Invite friends using your personal link.";
  const rank=member.rank;
  byId("member-rank").textContent=Number.isFinite(Number(rank))&&Number(rank)>0?"#"+rank:"—";
  const count=Math.max(0,Number(member.referralCount)||0);
  byId("member-count").textContent=String(count);byId("member-device").textContent=member.device||"—";
  const ordered=[...milestones].sort((a,b)=>a.count-b.count).filter(m=>Number.isFinite(Number(m.count))&&Number(m.count)>0);
  const next=ordered.find(m=>m.count>count);
  byId("progress-label").textContent=next?count+" / "+next.count+" eligible referrals to "+next.label:(ordered.length?"All listed milestones reached.":"No milestones configured yet.");
  const max=ordered.length?Math.max(...ordered.map(m=>m.count)):1;
  const rail=byId("ref-progress");rail.setAttribute("aria-valuemax",String(max));rail.setAttribute("aria-valuenow",String(Math.min(count,max)));
  byId("ref-progress-bar").style.width=Math.min(100,count/max*100)+"%";
  const list=byId("milestones");list.replaceChildren();
  for(const m of ordered){const li=document.createElement("li");li.textContent=(count>=m.count?"✓ ":"")+m.count+" — "+m.label;if(count>=m.count)li.className="achieved";list.append(li);}
  const link=member.confirmed!==false&&member.referralLink&&safeLink(member.referralLink);
  byId("ref-link").value=link||"";byId("copy-link").disabled=!link;
  const shares=byId("share-links");shares.replaceChildren();
  if(link) {
    const encoded=encodeURIComponent(link), phrase=encodeURIComponent("Join me on the Swipe Wipe early-access waitlist!");
    const links=[["WhatsApp","https://wa.me/?text="+phrase+"%20"+encoded],["X","https://twitter.com/intent/tweet?text="+phrase+"&url="+encoded],["Facebook","https://www.facebook.com/sharer/sharer.php?u="+encoded],["Telegram","https://t.me/share/url?url="+encoded+"&text="+phrase],["Email","mailto:?subject="+encodeURIComponent("Swipe Wipe early access")+"&body="+phrase+"%0A"+encoded]];
    for(const [name,url] of links){const a=document.createElement("a");a.href=url;a.textContent=name;if(name!=="Email"){a.target="_blank";a.rel="noopener noreferrer";}shares.append(a);}
  }
  return true;
}
async function refreshMe() {
  try {const data=await request("/api/me");const result=renderMember(data);if(result&&location.hash==="#my-waitlist")byId("member-dashboard").scrollIntoView({block:"start"});return result;} catch {return false;}
}
byId("signup-form").addEventListener("submit",async event=>{
  event.preventDefault(); return; // Static preview intentionally has no signup.
  event.preventDefault();
  const form=event.currentTarget, button=byId("submit-signup"), message=byId("form-status");
  if(!form.reportValidity())return;
  if(!navigator.onLine){status(message,"You're offline. Reconnect, then try joining again.","error");return;}
  button.disabled=true;button.textContent="Joining…";form.setAttribute("aria-busy","true");status(message,"Submitting your request…");
  const slow=setTimeout(()=>status(message,"Still working. Your request is being processed."),3500);
  const body={email:byId("email").value.trim(),name:byId("name").value.trim(),device:byId("device").value,consent:byId("consent").checked,ref,utm,website:byId("website").value};
  try {
    const data=await request("/api/signup",{method:"POST",body});
    const hasMember=Boolean(data.member||data.dashboard)&& (renderMember(data.member?data:{member:data.dashboard,milestones:data.milestones})||await refreshMe());
    if(hasMember) {
      status(message,member.confirmed===false?"Request received. Please confirm your email. Development mode queues messages locally rather than sending them.":"You're on the waitlist. Your private dashboard is ready."+ (data.emailDelivery==="DEV_NOT_SENT"?" Email delivery is disabled in this development environment.":""),"success");
      byId("member-dashboard").scrollIntoView({behavior:reducedMotion.matches?"auto":"smooth",block:"start"});
      form.reset();
    } else {
      status(message,data.message||"Request received. If you're eligible, check your email for the private access or confirmation link. On development deployments, messages are captured locally instead of sent.","success");
      byId("access-email").value=body.email;
    }
  } catch(error) {status(message,error.message,"error");}
  finally{clearTimeout(slow);button.disabled=false;button.replaceChildren(document.createTextNode("Join waitlist ↗"));form.removeAttribute("aria-busy");}
});
byId("access-toggle").addEventListener("click",()=>{
  return; // Static preview.
  const form=byId("access-form");form.hidden=!form.hidden;byId("access-toggle").setAttribute("aria-expanded",String(!form.hidden));if(!form.hidden)byId("access-email").focus();
});
byId("access-form").addEventListener("submit",async event=>{
  event.preventDefault(); return; // Static preview intentionally has no signup.
  event.preventDefault(); const form=event.currentTarget,button=form.querySelector("button"),message=byId("access-status");
  if(!form.reportValidity())return;button.disabled=true;status(message,"Submitting your request…");
  try {const data=await request("/api/access",{method:"POST",body:{email:byId("access-email").value.trim()}});status(message,data.message||"If the address is eligible, a private access link is prepared. Development messages are stored in an outbox rather than delivered.","success");}
  catch(error){status(message,error.message,"error");}finally{button.disabled=false;}
});
byId("copy-link").addEventListener("click",async()=>{
  const input=byId("ref-link");if(!input.value)return;
  try{await navigator.clipboard.writeText(input.value);status(byId("copy-status"),"Invitation link copied.","success");}
  catch {input.select();input.setSelectionRange(0,input.value.length);status(byId("copy-status"),"Select and copy your invitation link.");}
});
byId("signout").addEventListener("click",async()=>{
  const button=byId("signout");button.disabled=true;
  try{await request("/api/logout",{method:"POST",body:{}});member=null;byId("member-dashboard").hidden=true;status(byId("form-status"),"Signed out of this device.");}
  catch(error){status(byId("copy-status"),error.message,"error");}
  finally{button.disabled=false;}
});

const examples=[
  {image:"./assets/hills.svg", photo:"./assets/photo-1.webp",title:"Weekend escape",desc:"Memory • sample photo",alt:"Sample mountain landscape"},
  {image:"./assets/sea.svg", photo:"./assets/photo-2.webp",title:"A little sunshine",desc:"Memory • sample photo",alt:"Sample sunlit leaves"},
  {image:"./assets/city.svg", photo:"./assets/photo-3.webp",title:"City wander",desc:"Memory • sample photo",alt:"Sample coastal street"}
];
let demoIndex=0,demoMoving=false;
const availablePhotos=new Map();
function swapPhoto(el,webp,fallback) {
  const candidate=new Image();
  candidate.onload=()=>{availablePhotos.set(webp,true);if(!el.dataset.photoTarget||el.dataset.photoTarget===webp)el.src=webp;};
  candidate.onerror=()=>{availablePhotos.set(webp,false);};
  if(availablePhotos.get(webp)) el.src=webp;
  else if(availablePhotos.get(webp)===false) el.src=fallback;
  else candidate.src=webp;
}
function renderPhoto() {
  const example=examples[demoIndex], image=byId("demo-image");
  image.src=example.image;image.alt=example.alt;image.dataset.photoTarget=example.photo;
  swapPhoto(image,example.photo,example.image);
  byId("demo-photo-label").textContent=example.title;byId("demo-photo-date").textContent=example.desc;byId("demo-counter").textContent=(demoIndex+1)+" / "+examples.length+" photos";byId("demo-progress").style.width=(demoIndex+1)/examples.length*100+"%";
}
function feedback(keep,show=true) {
  const stamp=byId("demo-feedback");
  stamp.textContent=keep?"KEEP":"REVIEW";
  stamp.classList.remove("remove-stamp","show");
  if(!keep)stamp.classList.add("remove-stamp");
  if(show)stamp.classList.add("show");
}
function clearDrag(){
  const card=byId("demo-photo");
  card.classList.remove("dragging");
  card.style.setProperty("--drag-x","0px");card.style.setProperty("--drag-y","0px");card.style.setProperty("--drag-rotate","0deg");
}
function swipe(keep) {
  if(demoMoving)return;demoMoving=true;
  const card=byId("demo-photo");
  clearDrag();feedback(keep);
  if(!reducedMotion.matches)card.classList.add(keep?"swipe-right":"swipe-left");
  const statement=keep?"Kept sample photo.":"Queued sample photo for review. No actual photo was changed.";
  byId("demo-announcement").textContent=statement;
  byId("demo-status").textContent=keep?"Kept · sample decision":"Queued · review before deletion";
  setTimeout(()=>{
    card.classList.add("no-animate");
    demoIndex=(demoIndex+1)%examples.length;renderPhoto();
    card.classList.remove("swipe-right","swipe-left");byId("demo-feedback").classList.remove("show");demoMoving=false;
    if(!reducedMotion.matches&&typeof requestAnimationFrame==="function")requestAnimationFrame(()=>requestAnimationFrame(()=>card.classList.remove("no-animate")));
    else card.classList.remove("no-animate");
  },reducedMotion.matches?0:300);
}
byId("demo-keep").addEventListener("click",()=>swipe(true));byId("demo-remove").addEventListener("click",()=>swipe(false));
let swipeStart=null;
const deck=byId("demo-deck");
deck.addEventListener("pointerdown",e=>{
 if(demoMoving||e.button>0||e.isPrimary===false)return;
 swipeStart={x:e.clientX,y:e.clientY,id:e.pointerId,t:Date.now()};
 try{deck.setPointerCapture(e.pointerId)}catch{}
});
deck.addEventListener("pointermove",e=>{
 if(!swipeStart||swipeStart.id!==e.pointerId||demoMoving)return;
 const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;
 if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
 // Vertical page scrolling is never captured as a cleanup decision.
 if(Math.abs(dx)<Math.abs(dy)*1.15){clearDrag();byId("demo-feedback").classList.remove("show");return;}
 if(!reducedMotion.matches){const card=byId("demo-photo");card.classList.add("dragging");card.style.setProperty("--drag-x",Math.max(-140,Math.min(140,dx))+"px");card.style.setProperty("--drag-y",Math.max(-14,Math.min(14,dy*.12))+"px");card.style.setProperty("--drag-rotate",Math.max(-15,Math.min(15,dx*.10))+"deg");}
 feedback(dx>0,Math.abs(dx)>28);
});
deck.addEventListener("pointerup",e=>{
 if(!swipeStart||swipeStart.id!==e.pointerId)return;
 const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y,elapsed=Math.max(1,Date.now()-swipeStart.t);
 swipeStart=null;try{deck.releasePointerCapture(e.pointerId)}catch{}
 if(Math.abs(dx)>Math.abs(dy)*1.2&&(Math.abs(dx)>55||(Math.abs(dx)>28&&Math.abs(dx)/elapsed>.65)))swipe(dx>0);
 else{clearDrag();byId("demo-feedback").classList.remove("show");}
});
const cancelSwipe=()=>{swipeStart=null;clearDrag();byId("demo-feedback").classList.remove("show");};
deck.addEventListener("pointercancel",cancelSwipe);
deck.addEventListener("lostpointercapture",()=>{if(swipeStart)cancelSwipe()});
deck.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();swipe(e.key==="ArrowRight")}});
renderPhoto();
const galleryPhotos=[
  [".float-one img","photo-6.webp",""],
  [".float-two img","photo-4.webp",""],
  [".back-photo img","photo-3.webp",""],
  [".sphoto-1 img","photo-1.webp",""],
  [".sphoto-2 img","photo-2.webp",""],
  [".sphoto-3 img","photo-3.webp",""],
  [".video-art img","photo-3.webp","Sample coastal street video preview"],
  [".memory-photo img","photo-6.webp","Sample ocean sunset"],
  [".mini-memory img","photo-5.webp",""]
];
for(const [selector,file,alt] of galleryPhotos) {
  const el=document.querySelector(selector);
  if(el){el.alt=alt;swapPhoto(el,"./assets/"+file,el.getAttribute("src"));}
}

const chapters=[
  {title:"Find the clutter.",desc:"See a neat visual queue of media to review, month by month.",pill:"Ready to review"},
  {title:"Choose what stays.",desc:"Swipe right to keep a favorite or left to add it to your review queue.",pill:"Keep or review"},
  {title:"Review before you remove.",desc:"Make the final choice yourself. A clear, mindful cleanup is the goal.",pill:"Your final confirmation"}
];
const cinema=byId("cinema-stage"),trackEl=byId("cinema-track");
let storyCurrent=0,storyTarget=0,storyChapter=-1,storyFrame=0,lastFrame=0;
function drawStory(value) {
  const chapter=Math.max(0,Math.min(2,Math.round(value*2)));
  if(chapter!==storyChapter){
    storyChapter=chapter;
    byId("cinema-step").textContent="0"+(chapter+1)+" / 03";
    byId("cinema-title").textContent=chapters[chapter].title;byId("cinema-description").textContent=chapters[chapter].desc;byId("scene-pill").textContent=chapters[chapter].pill;
    for(const b of document.querySelectorAll("[data-scene]")) {if(Number(b.dataset.scene)===chapter)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");}
  }
  const splay=Math.sin(value*Math.PI);
  cinema.style.setProperty("--phase",value.toFixed(3));
  cinema.style.setProperty("--splay",Math.pow(Math.max(0,splay),.7).toFixed(3));
  cinema.style.setProperty("--spin",(-9+value*16).toFixed(2)+"deg");
}
function frame(now) {
  const elapsed=lastFrame?Math.min(100,now-lastFrame):16;lastFrame=now;
  storyCurrent+=(storyTarget-storyCurrent)*(1-Math.exp(-elapsed/120));drawStory(storyCurrent);
  if(Math.abs(storyTarget-storyCurrent)>.001) storyFrame=requestAnimationFrame(frame);
  else {storyCurrent=storyTarget;drawStory(storyCurrent);storyFrame=0;lastFrame=0;}
}
function updateScroll(){
  if(reducedMotion.matches)return;
  const rect=trackEl.getBoundingClientRect(), top=cinema.getBoundingClientRect().top;
  const travel=Math.max(1,trackEl.offsetHeight-cinema.offsetHeight);
  // Sticky position is the stage's actual top; before entering and after leaving,
  // clamping fixes the first/last frame and reverses correctly.
  storyTarget=Math.max(0,Math.min(1,(top-rect.top)/travel));
  if(!storyFrame)storyFrame=requestAnimationFrame(frame);
}
document.addEventListener("scroll",updateScroll,{passive:true});
window.addEventListener("resize",updateScroll,{passive:true});
for(const button of document.querySelectorAll("[data-scene]")) button.addEventListener("click",()=>{
  const value=Number(button.dataset.scene)/2;
  if(reducedMotion.matches){storyCurrent=storyTarget=value;drawStory(value);return;}
  const scrollTop=window.scrollY+trackEl.getBoundingClientRect().top-parseFloat(getComputedStyle(cinema).top);
  window.scrollTo({top:scrollTop+(trackEl.offsetHeight-cinema.offsetHeight)*value,behavior:"smooth"});
});
drawStory(0);updateScroll();/* Preview: no live configuration or session lookup. */
