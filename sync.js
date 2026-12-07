// sync.js — pure library merge + tiny GitHub Contents client. Used by app.js (window.WLSync) and by node tests.
(function(root){
'use strict';
const REPO='DavidJohnHarries/workout-data';
const GROUPS=['A','B','C','misc'];
const uniq=a=>[...new Set(a)];
function norm(r){return {id:String(r.id),name:String(r.name==null?'':r.name),type:['w','bw','t'].includes(r.type)?r.type:'w',
  group:GROUPS.includes(r.group)?r.group:'misc',note:typeof r.note==='string'?r.note:'',mark:r.mark==='flag'||r.mark==='avoid'?r.mark:'',
  aliases:uniq((r.aliases||[]).filter(x=>typeof x==='string')),updatedAt:+r.updatedAt||0,...(r.deleted?{deleted:true}:{})}}
const emptyDoc=()=>({version:1,order:[],orderAt:0,items:{}});
// Canonical signature of a whole library doc (incl. timestamps) — equal sigs mean nothing to push/apply.
function sigLib(d){d=d||emptyDoc();const ids=Object.keys(d.items||{}).sort();
  return JSON.stringify([d.order||[],+d.orderAt||0,ids.map(id=>{const r=norm(d.items[id]);return [r.id,r.name,r.type,r.group,r.note,r.mark,r.aliases.slice().sort(),r.updatedAt,!!r.deleted]})])}
// What the user can SEE: live exercises in order, without timestamps. Used to decide whether the UI needs a refresh.
function visSig(d){d=d||emptyDoc();return JSON.stringify((d.order||[]).filter(id=>d.items[id]&&!d.items[id].deleted).map(id=>{const r=norm(d.items[id]);return [r.id,r.name,r.type,r.group,r.note,r.mark,r.aliases.slice().sort()]}))}
// mergeLib(local, remote, {first, now}) -> merged doc. Pure and deterministic; both sides converge on the same result.
//  - per exercise: higher updatedAt wins; tie => local (or the tombstone). Aliases are unioned.
//  - first connect: this phone's data wins ties; remote-only exercises that were never edited (updatedAt 0 = untouched seed) are
//    NOT resurrected on a phone that has data (they become tombstones); local order is authoritative.
//  - duplicate live names are resolved deterministically (smallest id kept, others tombstoned).
function mergeLib(local,remote,o){o=o||{};local=local||emptyDoc();remote=remote||emptyDoc();
  const first=!!o.first,now=o.now||Date.now();
  const L=local.items||{},R=remote.items||{};
  const hasLocal=Object.values(L).some(r=>!r.deleted);
  const items={};
  for(const id of uniq([...Object.keys(L),...Object.keys(R)])){
    const l=L[id]?norm(L[id]):null,r=R[id]?norm(R[id]):null;let pick;
    if(l&&!r)pick=l;
    else if(r&&!l){pick=(first&&hasLocal&&!r.deleted&&r.updatedAt===0)?{...r,deleted:true,updatedAt:1}:r}
    else{const key=x=>JSON.stringify([x.name,x.type,x.group,x.note,x.mark,!!x.deleted]);
      pick=l.updatedAt>r.updatedAt?l:r.updatedAt>l.updatedAt?r:key(l)===key(r)?l:first?l:(l.deleted!==r.deleted?(l.deleted?l:r):(key(l)>key(r)?l:r));
      pick={...pick,aliases:uniq([...l.aliases,...r.aliases]).filter(x=>x!==pick.name)}}
    items[id]=pick}
  const byName=new Map();
  for(const id of Object.keys(items).sort()){const it=items[id];if(it.deleted)continue;const k=it.name.trim().toLowerCase();
    if(!byName.has(k))byName.set(k,it);else{const w=byName.get(k);items[id]={...it,deleted:true,updatedAt:Math.max(it.updatedAt,w.updatedAt)+1}}}
  const live=id=>items[id]&&!items[id].deleted;
  const lo=local.order||[],ro=remote.order||[],la=+local.orderAt||0,ra=+remote.orderAt||0;
  let pri,sec,orderAt;
  if(first&&hasLocal){pri=lo;sec=ro;orderAt=Math.max(la,ra,now)}
  else if(la>ra){pri=lo;sec=ro;orderAt=la}
  else if(ra>la){pri=ro;sec=lo;orderAt=ra}
  else{pri=ro.length?ro:lo;sec=lo;orderAt=la}
  const order=[];const seen=new Set();
  for(const id of [...pri,...sec,...Object.keys(items)])if(live(id)&&!seen.has(id)){seen.add(id);order.push(id)}
  return {version:1,order,orderAt,items}}
// Stable, diff-friendly JSON for library.json: live items in order, then tombstones by id.
function serializeLib(d){const items={};const ids=[...d.order,...Object.keys(d.items).filter(i=>!d.order.includes(i)).sort()];
  for(const id of ids){const r=norm(d.items[id]);const o={id:r.id,name:r.name,type:r.type,group:r.group,note:r.note,mark:r.mark};
    if(r.aliases.length)o.aliases=r.aliases;o.updatedAt=r.updatedAt;if(r.deleted)o.deleted=true;items[id]=o}
  return JSON.stringify({version:1,order:d.order,orderAt:+d.orderAt||0,items},null,2)+'\n'}
function parseLib(text){const d=JSON.parse(text);if(!d||typeof d!=='object'||!d.items||typeof d.items!=='object')throw new Error('library.json has an unexpected shape');
  if(!Array.isArray(d.order))d.order=[];return d}
function hashStr(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36)+':'+s.length}

// ---- GitHub Contents API client
function b64enc(s){const b=new TextEncoder().encode(s);let bin='';for(let i=0;i<b.length;i++)bin+=String.fromCharCode(b[i]);return btoa(bin)}
function b64dec(s){const bin=atob(String(s).replace(/\s/g,''));const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return new TextDecoder().decode(u)}
function HttpError(status,msg,extra){const e=new Error(msg||('HTTP '+status));e.status=status;Object.assign(e,extra||{});return e}
function client(token,repo,f){repo=repo||REPO;f=f||((...a)=>root.fetch(...a));
  const base='https://api.github.com/repos/'+repo;
  async function req(method,path,body,hdr,noStore){
    let res;
    try{res=await f(base+path,{method,headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{}),...(hdr||{})},body:body?JSON.stringify(body):undefined,...(noStore?{cache:'no-store'}:{})})}
    catch(e){throw HttpError(0,'offline',{offline:true})}
    return res}
  async function fail(res){let m='';try{m=(await res.json()).message||''}catch(_){}
    const rate=res.status===403&&res.headers.get('x-ratelimit-remaining')==='0';
    return HttpError(res.status,m||('HTTP '+res.status),{rate,auth:res.status===401||(res.status===403&&!rate)})}
  return {
    async check(){const r=await req('GET','',null,null,true);if(!r.ok)throw await fail(r);return true},
    // -> {status:200,sha,text,etag} | {status:304} | {status:404}
    async getFile(path,etag){const r=await req('GET','/contents/'+path+'?ref=main',null,etag?{'If-None-Match':etag}:null,!etag);
      if(r.status===304)return {status:304};if(r.status===404)return {status:404};if(!r.ok)throw await fail(r);
      const j=await r.json();return {status:200,sha:j.sha,text:b64dec(j.content),etag:r.headers.get('etag')||null}},
    // -> {ok,status,sha}; status 409/422 = stale sha (caller re-fetches, merges, retries)
    async putFile(path,text,sha,message){const r=await req('PUT','/contents/'+path,{message,content:b64enc(text),branch:'main',...(sha?{sha}:{})});
      if(r.status===409||r.status===422)return {ok:false,status:r.status};if(!r.ok)throw await fail(r);
      const j=await r.json();return {ok:true,status:r.status,sha:j.content&&j.content.sha}},
    async delFile(path,sha,message){const r=await req('DELETE','/contents/'+path,{message,sha,branch:'main'});
      if(r.status===409||r.status===422||r.status===404)return {ok:false,status:r.status};if(!r.ok)throw await fail(r);return {ok:true,status:r.status}},
    // -> {'2026-12-06.json':sha,...}
    async listDir(path){const r=await req('GET','/contents/'+path+'?ref=main',null,null,true);if(r.status===404)return {};if(!r.ok)throw await fail(r);
      const j=await r.json();const m={};(Array.isArray(j)?j:[]).forEach(x=>{if(x.type==='file')m[x.name]=x.sha});return m}}}

const api={REPO,norm,emptyDoc,sigLib,visSig,mergeLib,serializeLib,parseLib,hashStr,client,b64enc,b64dec};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.WLSync=api;
})(typeof window!=='undefined'?window:globalThis);
