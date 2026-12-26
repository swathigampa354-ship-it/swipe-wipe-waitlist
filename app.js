"use strict";
const byId = id => document.getElementById(id);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeButton = byId("theme-toggle");
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.setAttribute("aria-pressed",String(theme === "dark"));
  themeButton.setAttribute("aria-label",theme === "dark"?"Switch to light mode":"Switch to dark mode");
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#101c19" : "#f8f6f1";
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
function swipe(keep) {
  if(demoMoving)return;demoMoving=true;
  const card=byId("demo-photo");card.classList.add(keep?"swipe-right":"swipe-left");
  byId("demo-announcement").textContent=keep?"Kept sample photo.":"Queued sample photo for removal. No actual photo was changed.";
  setTimeout(()=>{demoIndex=(demoIndex+1)%examples.length;renderPhoto();card.classList.remove("swipe-right","swipe-left");demoMoving=false;},reducedMotion.matches?0:340);
}
byId("demo-keep").addEventListener("click",()=>swipe(true));byId("demo-remove").addEventListener("click",()=>swipe(false));
let swipeStart=null;
byId("demo-deck").addEventListener("pointerdown",e=>{swipeStart={x:e.clientX,y:e.clientY};});
byId("demo-deck").addEventListener("pointerup",e=>{if(swipeStart){const dx=e.clientX-swipeStart.x,dy=e.clientY-swipeStart.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.2)swipe(dx>0);swipeStart=null;}});
byId("demo-deck").addEventListener("pointercancel",()=>swipeStart=null);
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
drawStory(0);updateScroll();
