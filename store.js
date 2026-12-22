/* Storage and device linking. Scores live in this browser (IndexedDB).
   Linked devices talk directly to each other (WebRTC); the public PeerJS server only introduces them. */
{
const docs=new Map(), subs=new Set(), conns=new Set(), PATH=/^scores\/[\w-]+(\/measures\/[\w-]+)?$/;
const open=new Promise((ok,no)=>{const r=indexedDB.open('staff-notebook',1);r.onupgradeneeded=()=>r.result.createObjectStore('docs');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const loaded=open.then(d=>new Promise((ok,no)=>{const r=d.transaction('docs').objectStore('docs').openCursor();r.onsuccess=()=>{const c=r.result;if(!c)return ok();docs.set(c.key,c.value);c.continue()};r.onerror=()=>no(r.error)}));
const write=list=>open.then(d=>new Promise((ok,no)=>{const t=d.transaction('docs','readwrite'),s=t.objectStore('docs');for(const [p,x] of list)s.put(x,p);t.oncomplete=ok;t.onerror=t.onabort=()=>no(t.error)}));
const shot=(id,d)=>({id,exists:!!d,data:()=>d});
function fire(){
  for(const s of [...subs]){
    const now=new Map();for(const [p,x] of docs)if(x.d&&p.startsWith(s.c+'/')&&!p.slice(s.c.length+1).includes('/'))now.set(p.slice(s.c.length+1),x.d);
    const ch=[];for(const [k,d] of now)if(s.was.get(k)!==d)ch.push({type:s.was.has(k)?'modified':'added',doc:shot(k,d)});
    for(const [k,d] of s.was)if(!now.has(k))ch.push({type:'removed',doc:shot(k,d)});
    if(s.on&&!ch.length)continue;s.on=true;s.was=now;
    s.f({docs:[...now].map(([k,d])=>shot(k,d)),docChanges:()=>ch,metadata:{fromCache:false}});
  }
}
async function put(p,d){
  await loaded;const x={d:d&&structuredClone(d),v:Math.max(Date.now(),(docs.get(p)?.v||0)+1)};
  docs.set(p,x);fire();send([[p,x]]);await write([[p,x]]);
}
/* newest version of each document wins; deletions are kept as empty documents so they travel too */
async function merge(list,from){
  await loaded;const got=[];
  for(const e of Array.isArray(list)?list:[]){const [p,x]=Array.isArray(e)?e:[];if(typeof p!=='string'||!PATH.test(p)||!x||!Number.isFinite(x.v)||(x.d!==null&&typeof x.d!=='object'))continue;if(x.v>(docs.get(p)?.v||0)){const y={d:x.d,v:x.v};docs.set(p,y);got.push([p,y])}}
  if(got.length){fire();send(got,from);await write(got)}return got.length;
}
const send=(list,except)=>{for(const c of conns)if(c!==except&&c.open)c.send({docs:list})};
const db={doc:p=>({set:d=>put(p,d),delete:()=>put(p,null)}),collection:c=>({onSnapshot(f){const s={c,f,was:new Map()};subs.add(s);loaded.then(()=>subs.has(s)&&fire());return()=>subs.delete(s)}})};

/* files: the iPad share sheet, or an ordinary download */
const downloads={async save({filename,data}){
  const type=filename.endsWith('.pdf')?'application/pdf':filename.endsWith('.json')?'application/json':'application/vnd.recordare.musicxml+xml', f=new File([data],filename,{type});
  if(navigator.maxTouchPoints>1&&matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){
    try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')throw{code:'declined'}}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}};

/* linking: one device shows a code (host), the others enter it */
let link=null, peer=null, timer=0, gen=0, note='';try{link=JSON.parse(localStorage.getItem('staff.link'))}catch{}
const tell=s=>{if(s!=null)note=s;dispatchEvent(new Event('staff-link'))};
function wire(c){
  c.on('open',()=>{conns.add(c);tell('Linked. Changes appear on both devices.');loaded.then(()=>c.send({docs:[...docs]}))});
  c.on('data',m=>merge(m?.docs,c).catch(console.error));
  const off=()=>{if(conns.delete(c)||link?.role==='guest')tell('Waiting for the other device…');if(link?.role==='guest')later()};
  c.on('close',off);c.on('error',off);
}
const later=(ms=4000)=>{clearTimeout(timer);timer=setTimeout(start,ms)};
function start(){
  clearTimeout(timer);const g=++gen;peer?.destroy();conns.clear();peer=null;if(!link||!window.Peer)return tell('');
  tell('Waiting for the other device…');
  const id='staffnb-'+link.code, p=peer=link.role==='host'?new Peer(id):new Peer();
  const mine=f=>(...a)=>{if(g===gen)f(...a)};
  p.on('open',mine(()=>{if(link.role==='guest'){wire(p.connect(id,{reliable:true}));timer=setTimeout(mine(()=>{if(!conns.size)start()}),12000)}}));
  p.on('connection',mine(wire));
  p.on('disconnected',mine(()=>{if(!conns.size)later()}));
  p.on('error',mine(e=>{if(!conns.size){tell(e.type==='network'||e.type==='server-error'?'Can’t connect right now. Trying again…':'Waiting for the other device…');later(5000)}}));
}
function setLink(l){link=l;try{l?localStorage.setItem('staff.link',JSON.stringify(l)):localStorage.removeItem('staff.link')}catch{}start()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&link&&![...conns].some(c=>c.open))start()});
addEventListener('online',()=>link&&start());
const ABC='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
window.staffStore={
  use:async n=>n==='db'?(await loaded,db):n==='downloads'?downloads:null,
  label:()=>[...conns].some(c=>c.open)?'Saved, live on both devices':'Saved on this device',
  link:()=>({code:link?.code,role:link?.role,note,live:conns.size>0}),
  host(){setLink({role:'host',code:[...crypto.getRandomValues(new Uint8Array(10))].map(b=>ABC[b%ABC.length]).join('')})},
  join(s){const code=s.toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length!==10)return false;setLink({role:'guest',code});return true},
  unlink:()=>setLink(null),
  backup:()=>JSON.stringify({app:'staff-notebook',docs:[...docs]}),
  restore:async t=>{const b=JSON.parse(t);if(b.app!=='staff-notebook')throw Error('not a backup');return merge(b.docs)},
};
addEventListener('load',()=>{if(link)start();navigator.storage?.persist?.();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(console.error)});
}
