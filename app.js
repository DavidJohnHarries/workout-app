const LS=k=>JSON.parse(localStorage.getItem(k)||'null'),SV=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const START=[['Dumbbell Bench Press','w'],['Dumbbell Row','w'],['Goblet Squat','w'],['Shoulder Press','w'],['Bicep Curl','w'],['Tricep Extension','w'],['Lunges','w'],['Romanian Deadlift','w'],['Push-ups','bw'],['Pull-ups','bw'],['Plank','t']];
let lib=LS('lib')||START.map(([n,t])=>({id:n,name:n,type:t}));SV('lib',lib);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today=()=>ymd(new Date());
const toD=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=toD(s);d.setDate(d.getDate()+n);return ymd(d)};
const pretty=s=>toD(s).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const MAXBACK=30;
let formGroup=null,formMark=null,logFilter='all';let last=LS('last')||{},hist=LS('hist')||[],days=LS('days')||{},sess=null,lastToday=null,view='log',summary=null,editing=null,openEd=null;
// ---- Migration from v1 (single 'sess', history keyed by timestamp)
hist.forEach(h=>{if(!h.day)h.day=ymd(new Date(h.date||Date.now()))});
(()=>{const old=LS('sess');if(old){const t=today();if(!days[t]&&(old.items&&old.items.length||old.notes))days[t]={date:t,items:old.items||[],notes:old.notes||''};localStorage.removeItem('sess')}})();
Object.values(days).forEach(d=>d.items.forEach(i=>{if(!i.uid)i.uid=uid()}));
const completed=d=>hist.some(h=>h.day===d);
function getDay(d){if(!days[d])days[d]={date:d,items:[],notes:''};return days[d]}
function goTo(d){sess=getDay(d);save()}
function ensureDay(){const t=today();if(lastToday!==t||!sess){lastToday=t;goTo(t);return true}return false}
var drag=null;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const save=()=>{SV('lib',lib);SV('last',last);SV('hist',hist);SV('days',days)};
const typeName={w:'Weighted',bw:'Bodyweight',t:'Timed'};
const GROUPS=['A','B','C','misc'];lib.forEach(e=>{if(!GROUPS.includes(e.group))e.group='misc';if(typeof e.note!=='string')e.note='';if(e.mark!=='flag'&&e.mark!=='avoid')e.mark=''});SV('lib',lib);
const gdot=(g,extra='')=>`<span class="gdot g-${g||'misc'}${extra}" aria-label="Group ${g||'misc'}">${g&&g!=='misc'?g:''}</span>`;
function typeDef(t){return t==='t'?{sets:3,secs:60}:t==='bw'?{sets:3,reps:10,weight:0}:{sets:3,reps:10,weight:25}}
// Last-used: most recent history entry before the selected date (by name or former names), else most recent overall.
function defaults(ex){const names=[ex.name,...(ex.aliases||[])],cur=sess?sess.date:today();let v=null;
 const prior=hist.filter(h=>h.day<cur).sort((a,b)=>a.day<b.day?1:-1);
 for(const h of prior){const it=h.items.find(i=>names.includes(i.name));if(it){const {name,type,dnote,...x}=it;v=x;break}}
 if(!v)v=last[ex.name];return {...typeDef(ex.type),...(v||{})}}
function fmtLine(it){const n=(it.dnote||'').trim().replace(/\s+/g,' ');return fmtBase(it)+(n?` (note: ${n})`:'')}
function fmtBase(it){const s=it.sets;
 if(it.type==='t')return `${it.name}: ${s} x ${it.secs}s`;
 if(!(it.weight>0))return `${it.name}: ${s} x ${it.reps} (bodyweight)`;
 if(it.type==='bw')return `${it.name}: ${s} x ${it.reps} @ +${it.weight} lb`;
 return `${it.name}: ${s} x ${it.reps} @ ${it.weight} lb`}
function fmtDate(d){return new Date(d).toLocaleDateString('en-US',{weekday:'short',year:'numeric',month:'short',day:'numeric'})}
function buildSummary(s){let t=`Workout - ${fmtDate(s.day?toD(s.day):s.date)}\n\n`+s.items.map(i=>'- '+fmtLine(i)).join('\n');if(s.notes.trim())t+=`\n\nNotes: ${s.notes.trim()}`;return t}
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),1500)}
const MARKS={flag:'★',avoid:'⊘'},MARKLBL={flag:'Do this next',avoid:'Avoid'};
const gmk=ex=>ex.mark?`<span class="gmk ${ex.mark}" aria-label="${MARKLBL[ex.mark]}">${MARKS[ex.mark]}</span>`:'';
const gcell=ex=>`<span class="gcell">${gdot(ex.group)}${gmk(ex)}</span>`;
const ntsHtml=(ex,it)=>{const l=(ex.note||'').trim(),d=((it&&it.dnote)||'').trim();return (l?`<span class="nt nt-l" aria-label="Lasting note">${esc(l)}</span>`:'')+(d?`<span class="nt nt-d" aria-label="Today's note">${esc(d)}</span>`:'')};
const rcls=ex=>(ex.mark==='avoid'?' avoid':'')+(ex.mark==='flag'?' flag':'')+(fMatch(ex)?'':' fhid');
function selBlock(ex,it){return `<div class="exblock${fMatch(ex)?'':' fhid'}" data-block="${it.uid}"><div class="ex sel${rcls(ex).replace(' fhid','')}" data-add="${esc(ex.id)}">${gcell(ex)}<span class="name">${esc(ex.name)}<small><span class="vlink" data-val="${esc(ex.name)}" data-ed="${it.uid}" aria-expanded="false">${shortVals(it)}</span></small><span class="nts">${ntsHtml(ex,it)}</span></span><button class="mark unsel" data-unsel="${it.uid}" aria-label="Remove from session">✓</button></div><div class="exed-wrap"></div></div>`}
function unsRow(ex){return `<div class="ex${rcls(ex)}" data-add="${esc(ex.id)}">${gcell(ex)}<span class="name">${esc(ex.name)}<small>${typeName[ex.type]}</small><span class="nts">${ntsHtml(ex,null)}</span></span><span class="mark">+</span></div>`}
// ---- Log filter (never persisted; always starts on All)
const FILTERS=[['all','All','All exercises'],['A','A','Group A'],['B','B','Group B'],['C','C','Group C'],['flag','★','Flagged'],['sel','✓','Selected']];
function fMatch(ex){const f=logFilter;if(f==='all')return true;if(f==='flag')return ex.mark==='flag';if(f==='sel')return !!sess&&sess.items.some(i=>i.name===ex.name);return (ex.group||'misc')===f}
const logRows=()=>[...document.querySelectorAll('#app > .ex[data-add], #app > .exblock')];
const exOf=r=>{const id=r.dataset.add||r.querySelector('[data-add]').dataset.add;return lib.find(e=>e.id===id)||{}};
const FEMPTY={flag:'No flagged exercises yet. Star one in the Exercises tab.',sel:'Nothing selected yet.',all:'',A:'No exercises in this group.',B:'No exercises in this group.',C:'No exercises in this group.'};
function updEmpty(){const e=$('#fempty');if(!e)return;const none=!lib.some(fMatch);if(none)e.textContent=FEMPTY[logFilter]||'';e.classList.toggle('on',none)}
function outerH(el){const r=el.getBoundingClientRect(),c=getComputedStyle(el);return r.height+(parseFloat(c.marginTop)||0)+(parseFloat(c.marginBottom)||0)}
const FP=['height','marginTop','marginBottom','paddingTop','paddingBottom'];
function rowGo(el,hide){
 const cs=getComputedStyle(el),full={};
 if(!hide)el.classList.remove('fhid');
 FP.forEach(k=>full[k]=parseFloat(cs[k])||0);full.height=el.getBoundingClientRect().height;
 const kf=(o,op)=>({height:o.height+'px',marginTop:o.marginTop+'px',marginBottom:o.marginBottom+'px',paddingTop:o.paddingTop+'px',paddingBottom:o.paddingBottom+'px',opacity:op});
 const zero={height:0,marginTop:0,marginBottom:0,paddingTop:0,paddingBottom:0};
 const outer=full.height+full.marginTop+full.marginBottom;
 el.classList.add('fanim');
 const ms=hide?200:220,anim=el.animate(hide?[kf(full,1),kf(zero,0)]:[kf(zero,0),kf(full,1)],{duration:ms,easing:'ease',fill:'forwards'});
 anim.pause();anim.currentTime=0;
 edPush(el,anim,ms,()=>{anim.cancel();el.classList.remove('fanim');if(hide)el.classList.add('fhid')},hide?outer:0,'f')}
function finishF(){if(!edDrive)return;edDrive.items.forEach(it=>{if(it.kind==='f'&&!it.done){it.done=true;it.ondone&&it.ondone()}})}
function pickAnchor(keep){const bar=barBottom();
 for(const r of keep){const b=r.getBoundingClientRect();if(b.top>=bar-1&&b.bottom<=innerHeight)return r}
 for(const r of keep){if(r.getBoundingClientRect().bottom>bar)return r}
 return null}
function applyFilter(anim){
 const rows=logRows(),want=r=>fMatch(exOf(r));
 if(!anim){rows.forEach(r=>{const w=want(r);r._fv=w;r.classList.toggle('fhid',!w)});updEmpty();return}
 if(edDrive&&edDrive.items.some(i=>i.kind==='f'&&!i.done)){const a=rows.find(r=>r._fv!==false&&!r.classList.contains('fhid')),t0=a?a.getBoundingClientRect().top:0;
  finishF();if(a&&a.isConnected){const d=a.getBoundingClientRect().top-t0;if(d)scrollBy(0,d)}}
 const ch=[],keep=[];
 rows.forEach(r=>{const w=want(r),vis=r._fv!==undefined?r._fv:!r.classList.contains('fhid');if(w!==vis)ch.push([r,w]);else if(w)keep.push(r)});
 if(!ch.length){updEmpty();return}
 const anchor=pickAnchor(keep),top=anchor?anchor.getBoundingClientRect().top:0;
 if(openEd){const b=document.querySelector(`.exblock[data-block="${openEd}"]`);if(b&&ch.some(([r,w])=>r===b&&!w))closeEditor()}   // editor whose row is leaving closes with the same animation
 ch.forEach(([r,w])=>{r._fv=w;rowGo(r,!w)});
 if(anchor)holdAnchor(anchor,top);
 updEmpty()}
function mountHtml(html){const d=document.createElement('div');d.innerHTML=html;return d.firstElementChild}
function bindLogRow(root){(root.matches?.('[data-add]')?root:root.querySelector('[data-add]')).onclick=onLogTap}
function onLogTap(e){e.preventDefault();const b=e.currentTarget;if(b.closest('[data-removing]'))return;
 const un=e.target.closest('[data-unsel]');if(un){e.stopPropagation();return removeItem(un.dataset.unsel)}
 const ed=e.target.closest('[data-ed]');if(ed){e.stopPropagation();toggleEditor(ed.dataset.ed);return}
 addToSess(b.dataset.add,b)}
function updateFinishBtn(){const b=$('#finish');if(!b)return;const on=!!sess.items.length;b.disabled=!on;if(on)b.style.removeProperty('opacity');else b.style.opacity='.4'}
function addToSess(id,el){const ex=lib.find(e=>e.id===id);if(!ex)return;
 if(sess.items.some(i=>i.name===ex.name)){if(el){el.classList.remove('nudge');void el.offsetWidth;el.classList.add('nudge')}return}
 const it={uid:uid(),name:ex.name,type:ex.type,...defaults(ex)};sess.items.push(it);save();
 if(view==='log'&&el&&el.isConnected){const top=el.getBoundingClientRect().top,closing=!!openEd;closeEditor();
  const block=mountHtml(selBlock(ex,it));el.replaceWith(block);bindLogRow(block);updateFinishBtn();if(closing)holdAnchor(block,top);return}
 view='log';render()}
function removeItem(u){const it=sess.items.find(x=>x.uid===u);if(!it)return;
 const ex=lib.find(e=>e.name===it.name);sess.items=sess.items.filter(x=>x.uid!==u);save();
 const block=document.querySelector(`.exblock[data-block="${u}"]`);
 const demote=()=>{if(ex&&block&&block.isConnected){const row=mountHtml(unsRow(ex));block.replaceWith(row);bindLogRow(row)}updateFinishBtn();if(logFilter==='sel')applyFilter(true)};
 updateFinishBtn();
 if(!(view==='log'&&block)){if(view==='log')render();return}
 if(openEd===u){block.dataset.removing='1';closeEditor(demote);return}
 demote()}
function shortVals(it){if(it.type==='t')return `${it.sets}x${it.secs}s`;
 const w=it.weight>0?(it.type==='bw'?`+${it.weight} lb`:`${it.weight} lb`):'bodyweight';
 return `${it.sets}x${it.reps} ${w}`}
function updVal(it){document.querySelectorAll('.ex [data-val]').forEach(n=>{if(n.dataset.val===it.name)n.textContent=shortVals(it)})}
function fields(it){return it.type==='t'?[['sets','Sets',1],['secs','Secs',5]]:[['sets','Sets',1],['reps','Reps',1],['weight',it.type==='bw'?'+lb':'lb',5]]}
function editorHtml(it){return fields(it).map(([k,l,st])=>`<div class="row"><label>${l}</label><button class="step" data-u="${it.uid}" data-k="${k}" data-d="-${st}">−</button><input inputmode="decimal" data-u="${it.uid}" data-k="${k}" value="${it[k]??0}"><button class="step" data-u="${it.uid}" data-k="${k}" data-d="${st}">+</button></div>`).join('')+`<div class="dn"><label for="dn-${it.uid}">Today's note <span>today only</span></label><textarea class="dnote" id="dn-${it.uid}" data-u="${it.uid}" rows="2" placeholder="e.g. felt easy, add weight next time…" aria-label="Note for today only">${esc(it.dnote||'')}</textarea></div>`}
function bindEditor(root){
 const item=u=>sess.items.find(x=>x.uid===u);
 // Steppers/inputs update state + the one input in place (no full re-render), so taps never land on a rebuilt/shifted DOM.
 root.querySelectorAll('.step').forEach(b=>b.onclick=()=>{const it=item(b.dataset.u);if(!it)return;const k=b.dataset.k;
  it[k]=Math.max(0,Math.round(((+it[k]||0)+ +b.dataset.d)*10)/10);save();
  const inp=root.querySelector(`input[data-u="${b.dataset.u}"][data-k="${k}"]`);if(inp)inp.value=it[k];updVal(it)});
 root.querySelectorAll('.row input').forEach(n=>{n.onfocus=()=>n.select();n.oninput=()=>{const it=item(n.dataset.u);if(!it)return;const v=parseFloat(n.value);it[n.dataset.k]=isNaN(v)||v<0?0:v;save();updVal(it)};
  n.onblur=()=>{const it=item(n.dataset.u);if(it)n.value=it[n.dataset.k]}});
 root.querySelectorAll('.dnote').forEach(n=>{n.oninput=()=>{const it=item(n.dataset.u);if(!it)return;it.dnote=n.value;save();updNts(it)}})}
function updNts(it){const b=document.querySelector(`.exblock[data-block="${it.uid}"]`),ex=lib.find(e=>e.name===it.name),n=b&&b.querySelector('.nts');if(n&&ex)n.innerHTML=ntsHtml(ex,it)}
function barBottom(){const b=document.querySelector('.datebar');return (b?b.getBoundingClientRect().bottom:0)+8}
function visBottom(){const vv=window.visualViewport,nav=document.querySelector('nav');let bot=vv?vv.offsetTop+vv.height:innerHeight;if(nav){const t=nav.getBoundingClientRect().top;if(t<bot)bot=t}return bot-8}
function kbUp(){const vv=window.visualViewport;if(vv&&innerHeight-vv.height>80)return true;const a=document.activeElement;return !!(a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT')&&a===document.activeElement)}
function blurEd(){const a=document.activeElement;if(a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT')&&a.blur)a.blur()}
function waitKb(){return new Promise(res=>{const vv=window.visualViewport;let done=false,t;const fin=()=>{if(done)return;done=true;if(vv){vv.removeEventListener('resize',on);vv.removeEventListener('scroll',on)}res()};const on=()=>{clearTimeout(t);t=setTimeout(fin,120)};t=setTimeout(fin,350);if(vv){vv.addEventListener('resize',on);vv.addEventListener('scroll',on)}})}
function smoothY(to,ms){const from=scrollY;to=Math.max(0,to);if(Math.abs(to-from)<1)return Promise.resolve();ms=ms||280;return new Promise(res=>{const t0=performance.now(),ease=p=>1-Math.pow(1-p,3);const step=now=>{const p=Math.min(1,(now-t0)/ms);scrollTo(scrollX,from+(to-from)*ease(p));if(p<1)requestAnimationFrame(step);else res()};requestAnimationFrame(step)})}
function revealRow(el){if(!el||!el.isConnected)return Promise.resolve();const row=el.querySelector&&el.querySelector('.ex')||el,r=row.getBoundingClientRect(),top=barBottom(),bot=visBottom();if(r.top>=top-0.5&&r.bottom<=bot+0.5)return Promise.resolve();return smoothY(scrollY+(r.top-top),280)}
// ---- Keyboard handling: a hidden fixed focus-proxy opens the iOS keyboard without Safari scrolling the page; we then scroll smoothly ourselves and hand focus to the real field. No scroll watchers. ----
let kbProxy=null,kbTok=0,kbBusy=false,kbOwner=null;
function isFld(a){return !!a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT')}
const kbEst=()=>Math.round(Math.min(345,innerHeight*.5)); // typical iPhone keyboard + prediction bar until visualViewport reports the real height
function kbVis(){const vv=window.visualViewport;return !!(vv&&innerHeight-vv.height>80)}
function getProxy(){if(kbProxy&&kbProxy.isConnected)return kbProxy;const p=document.createElement('input');p.type='text';p.id='kbproxy';p.setAttribute('aria-hidden','true');p.tabIndex=-1;p.autocomplete='off';p.autocapitalize='off';p.spellcheck=false;p.setAttribute('autocorrect','off');document.body.appendChild(p);return kbProxy=p}
function kbPadOn(){const r=document.documentElement;r.style.setProperty('--kbx',kbEst()+'px');r.classList.add('kbpad')}
function kbPadOff(){document.documentElement.classList.remove('kbpad')}
function endKbPad(){const r=document.documentElement;if(!r.classList.contains('kbpad')||openEd||openLib||kbUp())return;
 const extra=kbEst(),max=Math.max(0,r.scrollHeight-extra-innerHeight);
 (scrollY>max+1?smoothY(max,250):Promise.resolve()).then(()=>{if(!openEd&&!openLib&&!kbUp())kbPadOff()})}
function libPadOn(h){const r=document.documentElement;r.style.setProperty('--libx',Math.round(h||480)+'px');r.classList.add('libpad')}
function libPadOff(){document.documentElement.classList.remove('libpad')}
function endLibPad(){const r=document.documentElement;if(!r.classList.contains('libpad')||openLib)return;
 const extra=parseFloat(r.style.getPropertyValue('--libx'))||0,max=Math.max(0,r.scrollHeight-extra-innerHeight);
 if(scrollY<=max+1){libPadOff();return}
 r.style.setProperty('--libx',Math.ceil(scrollY-max+2)+'px')} // shrink leftover pad so closing a tall editor doesn't clamp the page
window.addEventListener('scroll',()=>{if(!openLib&&document.documentElement.classList.contains('libpad'))endLibPad()},{passive:true})
function kbReset(){kbTok++;kbBusy=false;kbOwner=null}
// scroll delta (positive = down) that puts the whole block above the keyboard (real vv height, or ~45% estimate until it shrinks) without hiding its top under the datebar
function kbGeo(el,fld){const vv=window.visualViewport,real=vv?innerHeight-vv.height:0;const bottom=(real>80?vv.offsetTop+vv.height:innerHeight-kbEst())-8;const r=el.getBoundingClientRect(),up=r.top-barBottom(),need=r.bottom-bottom;let dy=need>0?Math.min(need,up):(up<0?up:0);if(fld){const fr=fld.getBoundingClientRect(),fb=fr.bottom+12-bottom-dy;if(fb>0)dy+=fb;const ft=fr.top-dy-barBottom();if(ft<0)dy+=ft}return dy}
function waitAnims(){return new Promise(res=>{const t0=performance.now();const f=()=>{if(!edDrive||performance.now()-t0>700)res();else requestAnimationFrame(f)};f()})}
function waitVV(ms){return new Promise(res=>{const vv=window.visualViewport;let t;const fin=()=>{clearTimeout(t);if(vv)vv.removeEventListener('resize',fin);res()};t=setTimeout(fin,ms);if(vv)vv.addEventListener('resize',fin)})}
function focusVia(field){
 const tok=++kbTok,block=field.closest('.exblock'),p=getProxy(),a=document.activeElement;
 const kbNow=a===p||(isFld(a)&&(kbVis()||kbOwner===a));
 kbBusy=true;const fin=()=>{if(tok===kbTok)kbBusy=false};
 if(!kbNow){kbPadOn();p.inputMode=field.tagName==='TEXTAREA'?'text':'decimal';try{p.focus({preventScroll:true})}catch(e){p.focus()}
  if(document.activeElement!==p){fin();field.focus();return}}  // proxy didn't take: plain native focus, no watchers
 const transfer=()=>{if(tok!==kbTok||!field.isConnected){fin();return}
  try{field.focus({preventScroll:true})}catch(e){field.focus()}
  if(field.tagName==='TEXTAREA'){const n=field.value.length;try{field.setSelectionRange(n,n)}catch(e){}}else{try{field.select()}catch(e){}}
  kbOwner=field;fin();
  waitKb().then(()=>{if(tok!==kbTok||!block||!block.isConnected)return;const dy=kbGeo(block,field);if(Math.abs(dy)>2)smoothY(scrollY+dy,250)})};  // last-resort net, only if actually hidden
 (async()=>{await waitAnims();if(!kbNow)await waitVV(140);if(tok!==kbTok)return;
  const dy=block?kbGeo(block,field):0;if(Math.abs(dy)>=1)await smoothY(scrollY+dy,280);transfer()})()}
function bindFocusProxy(f){
 let sx=0,sy=0,st=0,mv=false;
 f.addEventListener('touchstart',e=>{const t=e.touches&&e.touches[0];if(!t)return;sx=t.clientX;sy=t.clientY;st=Date.now();mv=false},{passive:true});
 f.addEventListener('touchmove',e=>{const t=e.touches&&e.touches[0];if(t&&(Math.abs(t.clientX-sx)>10||Math.abs(t.clientY-sy)>10))mv=true},{passive:true});
 f.addEventListener('touchend',e=>{
  if(mv||(e.touches&&e.touches.length)||Date.now()-st>600)return;
  if(document.activeElement===f&&(kbVis()||kbOwner===f))return;   // already editing: native tap positions the caret
  e.preventDefault();if(kbBusy)return;focusVia(f)},{passive:false});
 f.addEventListener('blur',()=>{if(kbOwner===f)kbOwner=null})}
function edCancel(wrap){
 const h=wrap.getBoundingClientRect().height;wrap.style.height=h+'px';
 if(edDrive){for(const it of edDrive.items){if(!it.done&&it.anim.effect&&it.anim.effect.target===wrap)it.done=true}}
 wrap.getAnimations().forEach(a=>a.cancel());return h}
let edDrive=null;
function edKick(){
 if(!edDrive||edDrive.raf)return;
 const step=now=>{
  const d=edDrive;d.raf=0;
  const hadF=d.items.some(i=>i.kind==='f'&&!i.done);
  // Compensate only for our height changes above the anchor so iOS keyboard scroll is not undone.
  for(const it of d.items){if(it.done)continue;it.anim.currentTime=Math.min(it.ms,now-it.t0);
   const wrap=it.anim.effect&&it.anim.effect.target,h=wrap?outerH(wrap):it.lastH,dh=(it.lastH||0)-h;it.lastH=h;
   if(d.el&&d.el.isConnected&&wrap&&dh){const wr=wrap.getBoundingClientRect(),er=d.el.getBoundingClientRect();if(wr.top<er.top-0.5)scrollTo(scrollX,scrollY-dh)}
   if(it.anim.currentTime>=it.ms){it.done=true;it.ondone&&it.ondone()}}
  // WebKit rounds scroll offsets, so fix only sub-pixel/rounding drift of the anchor; a keyboard-sized shift is never fought
  if(d.el&&d.el.isConnected){const dr=d.el.getBoundingClientRect().top-d.top,lim=hadF?1e6:12;if(dr&&Math.abs(dr)<=lim)scrollTo(scrollX,scrollY+dr)}
  if(d.items.some(it=>!it.done))d.raf=requestAnimationFrame(step);else edDrive=null};
 edDrive.raf=requestAnimationFrame(step)}
function edGo(wrap,from,to,ms,ondone){
 const anim=wrap.animate([{height:from+'px'},{height:to+'px'}],{duration:ms,easing:'ease',fill:'forwards'});
 anim.pause();anim.currentTime=0;

 edPush(wrap,anim,ms,ondone,from);return anim}
function edPush(el,anim,ms,ondone,lastH,kind){if(!edDrive)edDrive={items:[],el:null,top:0,raf:0};edDrive.items.push({anim,t0:performance.now(),ms,ondone,done:false,lastH,kind});edKick()}
let anchorEl=null;
function holdAnchor(el,top){anchorEl=el;if(!edDrive)edDrive={items:[],el:null,top:0,raf:0};edDrive.el=el;edDrive.top=top;edKick()}
function closeEditor(after,o){
 const keep=!!(o&&o.keepKb),waiting=!keep&&kbUp();kbReset();anchorEl=null;if(!keep)blurEd();
 const uid=openEd;openEd=null;const block=uid&&document.querySelector(`.exblock[data-block="${uid}"]`);
 if(!block){const go=()=>{if(after)after();endKbPad()};waiting?waitKb().then(go):go();return}
 const wrap=block.querySelector('.exed-wrap'),link=block.querySelector('.vlink');
 if(link){link.classList.remove('open');link.setAttribute('aria-expanded','false')}
 block.classList.remove('open');if(!wrap){if(after)after();return}
 const finish=()=>{if(openEd===uid)return;edCancel(wrap);wrap.style.height='';wrap.innerHTML='';
  const switched=openEd&&document.querySelector(`.exblock[data-block="${openEd}"]`);
  const go=()=>{const created=after&&after();const el=(anchorEl&&anchorEl.isConnected&&anchorEl)||switched||(block.isConnected?block:created);return revealRow(el).then(endKbPad)};
  if(waiting)waitKb().then(go);else go()};
 const h=edCancel(wrap);if(h<1){finish();return}
 edGo(wrap,h,0,200,finish)}
function openEditor(uid){
 const it=sess.items.find(x=>x.uid===uid),block=document.querySelector(`.exblock[data-block="${uid}"]`);if(!it||!block)return;
 const wrap=block.querySelector('.exed-wrap'),link=block.querySelector('.vlink');
 const from=edCancel(wrap);
 if(!wrap.querySelector('.exed')){wrap.innerHTML=`<div class="exed">${editorHtml(it)}</div>`;bindEditor(wrap);wrap.querySelectorAll('.row input, .dnote').forEach(bindFocusProxy)}
 if(link){link.classList.add('open');link.setAttribute('aria-expanded','true')}
 block.classList.add('open');openEd=uid;
 wrap.style.height='auto';const h=wrap.scrollHeight;wrap.style.height=from+'px';void wrap.offsetHeight;
 edGo(wrap,from,h,220,()=>{if(openEd===uid){edCancel(wrap);wrap.style.height='auto'}})}
// iOS Safari has no CSS overflow-anchor; keep the tapped row on-screen while another editor collapses above it.
function toggleEditor(uid){
 if(openEd===uid){closeEditor();return}
 const block=document.querySelector(`.exblock[data-block="${uid}"]`);
 const top=block?block.getBoundingClientRect().top:null;
 closeEditor();openEditor(uid);if(block&&top!=null)holdAnchor(block,top)}

let openLib=null;
const libBlock=id=>[...document.querySelectorAll('#libl > .exblock')].find(b=>b.dataset.id===id);
function libRowHtml(e){return `<div class="exblock" data-id="${esc(e.id)}"><div class="ex lr${e.mark==='avoid'?' avoid':''}"><span class="handle" aria-label="Drag to reorder">☰</span><button type="button" class="gcyc" data-g="${esc(e.id)}" aria-label="Change group">${gdot(e.group)}${gmk(e)}</button><span class="name">${esc(e.name)}<small>${typeName[e.type]}</small><span class="nts">${ntsHtml(e,null)}</span></span><button class="ed" data-edit="${esc(e.id)}" aria-label="Edit ${esc(e.name)}" aria-expanded="false">✎</button><button class="x" data-del="${esc(e.id)}" aria-label="Delete ${esc(e.name)}">🗑</button></div><div class="exed-wrap"></div></div>`}
function refreshLibRow(block,ex){if(!block)return;
 const row=block.querySelector('.ex');row.classList.toggle('avoid',ex.mark==='avoid');
 const g=row.querySelector('.gcyc');if(g)g.innerHTML=gdot(ex.group)+gmk(ex);
 const n=row.querySelector('.name');if(n)n.innerHTML=`${esc(ex.name)}<small>${typeName[ex.type]}</small><span class="nts">${ntsHtml(ex,null)}</span>`;
 const ed=row.querySelector('.ed');if(ed){ed.dataset.edit=ex.id;ed.setAttribute('aria-label','Edit '+ex.name)}}
function libFormHtml(ex){const opt=v=>ex.type===v?' selected':'';
 return `<div class="exed libed"><div class="grow"><button type="button" class="gbtn" aria-label="Group (tap to change)">${gdot(ex.group||'misc')}</button><input type="text" class="nn" placeholder="Name" value="${esc(ex.name)}" aria-label="Exercise name"></div>
  <select class="nt" aria-label="Type"><option value="w"${opt('w')}>Weighted</option><option value="bw"${opt('bw')}>Bodyweight</option><option value="t"${opt('t')}>Timed</option></select>
  <div class="flab">Priority</div><div class="seg" role="radiogroup" aria-label="Priority">${[['','None'],['flag','★ Do next'],['avoid','⊘ Avoid']].map(([k,l])=>`<button type="button" role="radio" class="${k}${(ex.mark||'')===k?' on':''}" data-m="${k}" aria-checked="${(ex.mark||'')===k}">${l}</button>`).join('')}</div>
  <div class="flab">Lasting note <span>shown every day</span></div><textarea class="exnote" rows="3" placeholder="Instructions or cues for this exercise…" aria-label="Lasting note">${esc(ex.note||'')}</textarea>
  <button type="button" class="btn full libsave">Save changes</button><button type="button" class="btn sec full libcancel">Cancel</button></div>`}
function closeLibEd(after){
 const waiting=kbUp();kbReset();anchorEl=null;blurEd();
 const id=openLib;openLib=null;const block=id&&libBlock(id);
 if(!block){const go=()=>{after&&after();endKbPad()};waiting?waitKb().then(go):go();return}
 const wrap=block.querySelector('.exed-wrap'),btn=block.querySelector('.ed');
 if(btn){btn.classList.remove('open');btn.setAttribute('aria-expanded','false')}
 block.classList.remove('open');if(!wrap){after&&after();return}
 const finish=()=>{if(openLib===id)return;edCancel(wrap);wrap.style.height='';wrap.innerHTML='';
  const switched=openLib&&libBlock(openLib);
  const go=()=>{const created=after&&after();const el=(anchorEl&&anchorEl.isConnected&&anchorEl)||switched||(block.isConnected?block:created);return revealRow(el).then(endKbPad).then(endLibPad)};
  if(waiting)waitKb().then(go);else go()};
 const h=edCancel(wrap);if(h<1){finish();return}
 edGo(wrap,h,0,200,finish)}
function openLibEd(id){
 const ex=lib.find(e=>e.id===id),block=libBlock(id);if(!ex||!block)return;
 const wrap=block.querySelector('.exed-wrap'),btn=block.querySelector('.ed');
 const from=edCancel(wrap);
 if(!wrap.querySelector('.exed')){wrap.innerHTML=libFormHtml(ex);bindLibForm(wrap,ex)}
 if(btn){btn.classList.add('open');btn.setAttribute('aria-expanded','true')}
 block.classList.add('open');openLib=id;
 wrap.style.height='auto';const h=wrap.scrollHeight;wrap.style.height=from+'px';void wrap.offsetHeight;
 libPadOn(h);edGo(wrap,from,h,200,()=>{if(openLib===id){edCancel(wrap);wrap.style.height='auto'}})}
function toggleLibEd(id){
 if(openLib===id){closeLibEd();return}
 const block=libBlock(id);const top=block?block.getBoundingClientRect().top:null;
 closeLibEd();openLibEd(id);if(block&&top!=null)holdAnchor(block,top)}
function bindLibForm(root,ex){
 root._g=ex.group||'misc';root._m=ex.mark||'';
 const gbtn=root.querySelector('.gbtn');
 gbtn.onclick=()=>{root._g=GROUPS[(GROUPS.indexOf(root._g)+1)%4];gbtn.innerHTML=gdot(root._g)};
 root.querySelector('.seg').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;root._m=b.dataset.m;root.querySelectorAll('.seg [data-m]').forEach(x=>{const on=x.dataset.m===root._m;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)})};
 root.querySelector('.libsave').onclick=()=>saveLibEd(root,ex);
 root.querySelector('.libcancel').onclick=()=>closeLibEd();
 root.querySelectorAll('.nn, .exnote').forEach(bindFocusProxy)}
function saveLibEd(root,ex){
 const n=root.querySelector('.nn').value.trim(),ty=root.querySelector('.nt').value,nt=(root.querySelector('.exnote').value||'').trim();
 if(!n)return;if(lib.some(e=>e!==ex&&e.name.toLowerCase()===n.toLowerCase()))return toast('Already exists');
 renameEx(ex,n,ty);ex.group=root._g;ex.note=nt;ex.mark=root._m||'';save();
 refreshLibRow(libBlock(ex.id),ex);closeLibEd();toast('Saved')}
function addNewEx(){
 const n=$('#nn').value.trim(),ty=$('#nt').value;if(!n)return;
 if(lib.some(e=>e.name.toLowerCase()===n.toLowerCase()))return toast('Already exists');
 const ex={id:n+'-'+Date.now(),name:n,type:ty,group:formGroup||'misc',note:($('#exnote').value||'').trim(),mark:formMark||''};
 lib.push(ex);save();
 const list=$('#libl'),block=mountHtml(libRowHtml(ex));list.appendChild(block);bindHandle(block.querySelector('.handle'),list);
 $('#nn').value='';$('#exnote').value='';$('#nt').value='w';formMark='';formGroup='misc';
 $('#gbtn').innerHTML=gdot('misc');document.querySelectorAll('#mseg button').forEach(x=>{const on=x.dataset.m==='';x.classList.toggle('on',on);x.setAttribute('aria-checked',on)});
 toast('Added')}
function bindLibList(list){
 setupReorder(list);
 list.addEventListener('pointerdown',e=>{if(e.target.closest('[data-g]'))e.stopPropagation()});
 list.onclick=e=>{
  const ed=e.target.closest('[data-edit]');
  if(ed){e.preventDefault();e.stopPropagation();toggleLibEd(ed.dataset.edit);return}
  const del=e.target.closest('[data-del]');
  if(del){e.preventDefault();e.stopPropagation();
   const ex=lib.find(x=>x.id===del.dataset.del);if(!ex||!confirm(`Delete ${ex.name}?`))return;
   const block=libBlock(ex.id);
   const gone=()=>{lib=lib.filter(x=>x!==ex);save();if(block&&block.isConnected)block.remove()};
   if(openLib===ex.id)closeLibEd(gone);else gone();return}
  const gc=e.target.closest('[data-g]');
  if(!gc)return;
  e.preventDefault();e.stopPropagation();
  const ex=lib.find(x=>x.id===gc.dataset.g);if(!ex)return;
  ex.group=GROUPS[(GROUPS.indexOf(ex.group)+1)%4];save();
  gc.innerHTML=gdot(ex.group)+gmk(ex);
  if(openLib===ex.id){const form=libBlock(ex.id)&&libBlock(ex.id).querySelector('.exed');if(form){form._g=ex.group;const b=form.querySelector('.gbtn');if(b)b.innerHTML=gdot(ex.group)}}}
}

function render(){endDrag();openEd=null;openLib=null;kbReset();kbPadOff();libPadOff();

 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===view));
 const a=$('#app');
 if(summary){$('#title').textContent='Summary';a.innerHTML=`<div class="card"><pre id="sum">${esc(summary)}</pre>
 <button class="btn full" id="copy">Copy</button>${navigator.share?'<button class="btn sec full" id="share">Share…</button>':''}
 <button class="btn sec full" id="done">Done</button><button class="btn sec full" id="back">← Back (edit workout)</button></div>`;
 $('#copy').onclick=()=>{commit();copy(summary)};if($('#share'))$('#share').onclick=()=>{commit();navigator.share({text:summary}).catch(()=>{})};
 $('#done').onclick=()=>{commit();if(sess.date!==today())goTo(today());summary=null;view='log';save();render();scrollTo(0,0)};
 $('#back').onclick=()=>{summary=null;view='log';render()};return}
 if(view==='log'){if(logFilter==='misc')logFilter='all';const t=today(),isT=sess.date===t,minD=addDays(t,-MAXBACK);$('#title').textContent='Log';
  const c0=completed(sess.date),stt=`<span class="stat ${c0?'ok':'no'}">${c0?'Sent ✓':'Not sent'}</span>`;
  const bar=`<div class="datebar${isT?'':' past'}"><button class="dnav" id="dprev" ${sess.date<=minD?'disabled':''} aria-label="Previous day">‹</button><span class="dlabel">${isT?'Today · ':''}${pretty(sess.date)}</span><button class="dnav" id="dnext" ${isT?'disabled':''} aria-label="Next day">›</button></div>`+
   (isT?(c0?`<div class="todayban">Today ${stt}<span class="muted"> · finishing again updates it</span></div>`:''):`<div class="pastban"><span>Past day: ${pretty(sess.date)}</span>${stt}</div>`);
  const chips=`<div class="chips" id="chips" role="group" aria-label="Filter exercises">`+FILTERS.map(([k,l,al])=>`<button type="button" class="chip${k==='flag'||k==='sel'?' ico':''}${logFilter===k?' on':''}" data-f="${k}" aria-label="${al}" title="${al}" aria-pressed="${logFilter===k}">${['A','B','C'].includes(k)?`<i class="cd g-${k}"></i>`:''}${l}</button>`).join('')+`</div>`;
  let h=bar+chips+lib.map(e=>{const it=sess.items.find(i=>i.name===e.name);return it?selBlock(e,it):unsRow(e)}).join('')+`<div class="fempty${lib.some(fMatch)?'':' on'}" id="fempty">${lib.some(fMatch)?'':FEMPTY[logFilter]}</div>`;
  h+=`<button class="btn full${isT?'':' pastbtn'}" id="finish" style="margin-top:12px${sess.items.length?'':';opacity:.4'}" ${sess.items.length?'':'disabled'}>${isT?'Finish workout':'Finish '+pretty(sess.date).replace(',','')}</button>`;
  h+=`<div class="card"><textarea id="notes" placeholder="Notes (optional)">${esc(sess.notes)}</textarea></div>`;
  a.innerHTML=h;
  a.querySelectorAll('[data-add]').forEach(bindLogRow);
  $('#notes').oninput=e=>{sess.notes=e.target.value;save()};
  $('#finish').onclick=finish;
  logRows().forEach(r=>{r._fv=!r.classList.contains('fhid')});
  $('#chips').onclick=e=>{const b=e.target.closest('.chip');if(!b||b.dataset.f===logFilter)return;logFilter=b.dataset.f;document.querySelectorAll('#chips .chip').forEach(c=>{const on=c.dataset.f===logFilter;c.classList.toggle('on',on);c.setAttribute('aria-pressed',on)});applyFilter(true)};
  const nav=d=>{if(document.activeElement)document.activeElement.blur();goTo(d);render();scrollTo(0,0)};
  $('#dprev').onclick=()=>{if(sess.date>minD)nav(addDays(sess.date,-1))};$('#dnext').onclick=()=>{if(sess.date<t)nav(addDays(sess.date,1))};
 }else if(view==='lib'){$('#title').textContent='Exercises';
  if(formGroup==null)formGroup='misc';if(formMark==null)formMark='';
  a.innerHTML=`<div class="card" id="addcard"><h3>Add exercise</h3><div class="grow"><button type="button" id="gbtn" class="gbtn" aria-label="Group (tap to change)">${gdot(formGroup)}</button><input type="text" id="nn" placeholder="New exercise name" value=""></div><select id="nt" aria-label="Type"><option value="w">Weighted</option><option value="bw">Bodyweight</option><option value="t">Timed</option></select>
  <div class="flab">Priority</div><div class="seg" id="mseg" role="radiogroup" aria-label="Priority">${[['','None'],['flag','★ Do next'],['avoid','⊘ Avoid']].map(([k,l])=>`<button type="button" role="radio" class="${k}${formMark===k?' on':''}" data-m="${k}" aria-checked="${formMark===k}">${l}</button>`).join('')}</div>
  <div class="flab">Lasting note <span>shown every day</span></div><textarea id="exnote" rows="3" placeholder="Instructions or cues for this exercise…" aria-label="Lasting note"></textarea>
  <button class="btn full" id="addex">Add exercise</button></div>`+
  '<div id="libl">'+lib.map(libRowHtml).join('')+'</div>';
  $('#mseg').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;formMark=b.dataset.m;document.querySelectorAll('#mseg button').forEach(x=>{const on=x.dataset.m===formMark;x.classList.toggle('on',on);x.setAttribute('aria-checked',on)})};
  $('#gbtn').onclick=()=>{formGroup=GROUPS[(GROUPS.indexOf(formGroup)+1)%4];$('#gbtn').innerHTML=gdot(formGroup)};
  bindFocusProxy($('#nn'));bindFocusProxy($('#exnote'));
  $('#addex').onclick=addNewEx;
  bindLibList($('#libl'));
 }else{$('#title').textContent='History';
  a.innerHTML=hist.length?hist.map((s,i)=>`<div class="card"><pre>${esc(buildSummary(s))}</pre><button class="btn sec" data-c="${i}">Copy</button> <button class="btn danger" data-d="${i}">Delete</button></div>`).join(''):'<p class="muted">No workouts yet.</p>';
  a.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>copy(buildSummary(hist[b.dataset.c])));
  a.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{if(confirm('Delete this workout?')){hist.splice(+b.dataset.d,1);save();render()}});
 }}
function snapshot(){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
 return {id:'d-'+sess.date,day:sess.date,date:toD(sess.date).getTime(),items:sess.items.map(({uid,...x})=>({...x})),notes:sess.notes}}
function finish(){const s=snapshot();summary=buildSummary(s);save();window.scrollTo(0,0);render()}
// Save to history only when committed (Copy/Share/Done). Upsert by session id => no duplicates if he goes Back and finishes again.
function commit(){const s=snapshot();const newer=hist.some(h=>h.day>s.day);if(!newer)s.items.forEach(({name,type,dnote,...v})=>last[name]=v);
 const i=hist.findIndex(h=>h.day===s.day);if(i>=0)hist[i]=s;else hist.unshift(s);hist.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:0);summary=buildSummary(s);save()}
function copy(t){(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Copied')).catch(()=>{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();toast('Copied')})}
// Rename/retype: keeps last-used values (moved to the new name; former names remembered for history lookups).
// Past history entries are untouched; per-date sessions (working copies) follow the new name/type.
function renameEx(ex,n,ty){const old=ex.name;
 if(n!==old){if(last[old]&&!last[n])last[n]=last[old];delete last[old];ex.aliases=[...new Set([...(ex.aliases||[]),old])].filter(x=>x!==n)}
 Object.values(days).forEach(d=>{d.items.forEach(i=>{if(i.name===old){i.name=n;if(i.type!==ty){Object.assign(i,{...typeDef(ty),...i,type:ty})}}})});
 ex.name=n;ex.type=ty}
function checkDay(){if(ensureDay())render()}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!summary&&!drag)checkDay()});
window.addEventListener('focus',()=>{if(!summary&&!drag)checkDay()});
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{summary=null;editing=null;formGroup=formMark=null;view=b.dataset.v;render()});
ensureDay();render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{scope:'./'});

// ---- Reordering. The dragged row is NEVER detached/re-inserted (that drops iOS pointer capture);
// only its siblings are moved around it. Cleanup always runs (up/cancel/lostcapture/touchend/blur/hidden/render).
document.addEventListener('touchmove',e=>{if(drag&&e.cancelable)e.preventDefault()},{passive:false});
function syncLibFromDom(list){const ids=[...list.children].map(n=>n.dataset.id);lib=ids.map(id=>lib.find(e=>e.id===id)).filter(Boolean);save()}
function endDrag(){if(!drag)return;const d=drag;drag=null;
 try{d.h.releasePointerCapture&&d.h.hasPointerCapture&&d.h.hasPointerCapture(d.id)&&d.h.releasePointerCapture(d.id)}catch(_){}
 d.row.classList.remove('dragging');d.row.style.transform='';if(d.list.isConnected)syncLibFromDom(d.list)}
function dragMove(e){if(!drag||(e.pointerId!=null&&e.pointerId!==drag.id))return;if(e.cancelable)e.preventDefault();
 const {row,list}=drag;row.style.transform='';const y=e.clientY;let sib;
 while((sib=row.previousElementSibling)&&y<sib.getBoundingClientRect().top+sib.offsetHeight/2)list.insertBefore(sib,row.nextElementSibling); // move sibling below row
 while((sib=row.nextElementSibling)&&y>sib.getBoundingClientRect().top+sib.offsetHeight/2)list.insertBefore(sib,row);                       // move sibling above row
 const r=row.getBoundingClientRect();row.style.transform=`translateY(${y-(r.top+r.height/2)}px)`;
 if(y<60)scrollBy(0,-8);else if(y>innerHeight-110)scrollBy(0,8)}
document.addEventListener('pointermove',dragMove,{passive:false});
['pointerup','pointercancel','touchend','touchcancel'].forEach(t=>document.addEventListener(t,e=>{if(drag&&(e.pointerId==null||e.pointerId===drag.id))endDrag()}));
window.addEventListener('blur',endDrag);document.addEventListener('visibilitychange',()=>{if(document.hidden)endDrag()});
function bindHandle(h,list){
 if(!h||h.dataset.bound)return;h.dataset.bound='1';
 h.addEventListener('pointerdown',e=>{if(drag)endDrag();e.preventDefault();
  if(openLib){closeLibEd();return}
  const row=h.closest('#libl > .exblock')||h.closest('.exblock');if(!row)return;
  drag={row,list,h,id:e.pointerId};row.classList.add('dragging');
  try{h.setPointerCapture(e.pointerId)}catch(_){}});
 h.addEventListener('lostpointercapture',e=>{if(drag&&e.pointerId===drag.id)endDrag()})}
function setupReorder(list){list.querySelectorAll('.handle').forEach(h=>bindHandle(h,list))}
