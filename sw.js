'use strict';
const API='https://api.github.com/repos/wangzhichao192-boop/cijian-sync';
const SCOPE=new URL(self.registration.scope), PREFIX=SCOPE.pathname+'private/';
const SESSION='cijian-private-session-v1';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function database(){return new Promise((resolve,reject)=>{const r=indexedDB.open(SESSION,1);r.onupgradeneeded=()=>r.result.createObjectStore('auth');r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);});}
async function session(mode,value){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('auth',mode==='get'?'readonly':'readwrite');const store=tx.objectStore('auth');const r=mode==='get'?store.get('token'):mode==='set'?store.put(value,'token'):store.delete('token');tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
const headers=token=>({Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
self.addEventListener('message',e=>{e.waitUntil((async()=>{try{
 if(!e.source?.url||new URL(e.source.url).origin!==SCOPE.origin||!new URL(e.source.url).pathname.startsWith(SCOPE.pathname))throw Error('无效页面');
 if(e.data?.type==='logout'){await session('remove');e.ports[0]?.postMessage({ok:true});return;}
 if(e.data?.type!=='login'||typeof e.data.token!=='string')throw Error('无效请求');
 const token=e.data.token;
 const repoRes=await fetch(API,{headers:headers(token),cache:'no-store',credentials:'omit',redirect:'error'});
 if(!repoRes.ok)throw Error('没有私有仓库权限');const repo=await repoRes.json();if(repo.private!==true||repo.full_name!=='wangzhichao192-boop/cijian-sync')throw Error('私有仓库状态错误');
 const userRes=await fetch('https://api.github.com/user',{headers:headers(token),cache:'no-store',credentials:'omit',redirect:'error'});
 if(userRes.ok){if((await userRes.json()).login!=='wangzhichao192-boop')throw Error('仅限仓库所有者');}else if(repo.permissions?.admin!==true)throw Error('无法验证所有者身份');
 await session('set',{token,expires:Date.now()+24*60*60*1000});e.ports[0]?.postMessage({ok:true});
 }catch(e2){e.ports[0]?.postMessage({ok:false,message:e2.message});}})());});
const TYPES={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json; charset=utf-8',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',ico:'image/x-icon',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf',pdf:'application/pdf',txt:'text/plain; charset=utf-8'};
const common={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function reject(status,message){return new Response(message,{status,headers:{...common,'Content-Type':'text/plain; charset=utf-8'}});}
function route(url){const path=url.pathname.slice(PREFIX.length);if(path==='diary/20.html')return{branch:'private-diaries',diaryNumber:'20'};if(!path.startsWith('site/'))return null;let parts;try{parts=path.slice(5).split('/').map(decodeURIComponent);}catch{return null;}if(parts.some(p=>p==='..'||p==='.'||p.includes('/')||p.includes('\\')||p.startsWith('.')))return null;if(parts.at(-1)==='')parts[parts.length-1]='index.html';return{branch:'site-assets',path:parts.join('/')};}
async function privateFetch(request,url){
 try{
  const auth=await session('get');if(!auth?.token||auth.expires<Date.now())return request.mode==='navigate'?Response.redirect(SCOPE.href,303):reject(401,'请重新登录。');
  const target=route(url);if(!target)return reject(404,'内容不存在。');
  if(target.diaryNumber){const listing=await fetch(`${API}/contents?ref=private-diaries`,{headers:headers(auth.token),cache:'no-store',credentials:'omit',redirect:'error'});if(!listing.ok)return reject(listing.status,'无法读取私人目录。');const files=await listing.json(),file=files.find(f=>f.type==='file'&&f.name.startsWith(target.diaryNumber+' ')&&f.name.endsWith('.html'));if(!file)return reject(404,'私人阅读不存在。');target.path=file.name;}
  const p=target.path.split('/').map(encodeURIComponent).join('/');const resource=`${API}/contents/${p}?ref=${target.branch}`;
  const h={...headers(auth.token),Accept:'application/vnd.github.raw+json'};
  const upstream=await fetch(resource,{headers:h,cache:'no-store',credentials:'omit',redirect:'error'});
  if(!upstream.ok)return reject(upstream.status,'无法读取私人内容。请返回入口重新登录。');
  const ext=target.path.split('.').at(-1).toLowerCase();const type=TYPES[ext]||'application/octet-stream';
  if(request.method==='HEAD')return new Response(null,{headers:{...common,'Content-Type':type}});
  if(ext==='html'){
   let html=await upstream.text();html=html.replace(/<\/body\s*>/i,`<script src="${SCOPE.pathname}private-session.js"></script></body>`);
   return new Response(html,{headers:{...common,'Content-Type':type}});
  }
  const range=request.headers.get('range');
  if(range){const bytes=await upstream.arrayBuffer(),total=bytes.byteLength;const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416,headers:{...common,'Content-Range':`bytes */${total}`}});const start=m[1]?Number(m[1]):Math.max(0,total-Number(m[2])),end=m[1]?(m[2]?Math.min(Number(m[2]),total-1):total-1):total-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=total||end<start)return new Response(null,{status:416,headers:{...common,'Content-Range':`bytes */${total}`}});return new Response(bytes.slice(start,end+1),{status:206,headers:{...common,'Content-Type':type,'Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});}
  return new Response(upstream.body,{headers:{...common,'Content-Type':type,'Accept-Ranges':'bytes'}});
 }catch{return reject(503,'私人内容暂时无法连接，请返回入口重试。');}
}
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(url.origin!==SCOPE.origin||!url.pathname.startsWith(PREFIX))return;if(!['GET','HEAD'].includes(e.request.method)){e.respondWith(reject(405,'不支持此操作。'));return;}e.respondWith(privateFetch(e.request,url));});
