'use strict';
const OWNER='wangzhichao192-boop', REPO='cijian-sync', KEY='cijian.github.auth.v1';
const API=`https://api.github.com/repos/${OWNER}/${REPO}`;
const $=id=>document.getElementById(id);
const say=s=>{$('status').textContent=s;};
const headers=token=>({Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
async function request(url,token){return fetch(url,{headers:headers(token),cache:'no-store',credentials:'omit',redirect:'error'});}
function stored(){try{const a=JSON.parse(localStorage.getItem(KEY)||'null');return a?.owner===OWNER&&a?.repo===REPO&&typeof a.token==='string'?a.token:'';}catch{return '';}}
async function workerMessage(type,token){
 if(!('serviceWorker' in navigator))throw Error('此浏览器不支持私人阅读入口，请使用 Safari、Chrome 或 Edge。');
 await navigator.serviceWorker.register('./sw.js',{scope:'./'});
 const worker=(await navigator.serviceWorker.ready).active;
 if(!worker)throw Error('私密访问服务暂未启动。');
 await new Promise((resolve,reject)=>{const channel=new MessageChannel();const timer=setTimeout(()=>reject(Error('登录服务超时，请刷新重试。')),20000);channel.port1.onmessage=e=>{clearTimeout(timer);e.data?.ok?resolve():reject(Error(e.data?.message||'权限保存失败'));};worker.postMessage({type,token},[channel.port2]);});
}
async function login(token){
 $('submit').disabled=true;say('正在验证 GitHub 访问权限…');
 try{
  token=token.trim();if(!/^[\x21-\x7e]+$/.test(token))throw Error('Token 格式无效。');
  const r=await request(API,token);if(!r.ok)throw Error('无法访问私有仓库，请检查 Token。');const repo=await r.json();
  if(repo.full_name!==`${OWNER}/${REPO}`||repo.private!==true)throw Error('仓库未处于预期的私有状态，已拒绝登录。');
  const user=await request('https://api.github.com/user',token);let userLogin='';
  if(user.ok){userLogin=(await user.json()).login;if(userLogin!==OWNER)throw Error('仅允许词间所有者登录。');}
  else if(repo.permissions?.admin!==true)throw Error('无法验证账号所有者权限。');
  // Check the private diary branch as actual content access, not just metadata permission.
  const content=await request(`${API}/contents?ref=private-diaries`,token);if(!content.ok)throw Error('Token 缺少私有内容读取权限。');
  await workerMessage('login',token);
  localStorage.setItem(KEY,JSON.stringify({owner:OWNER,repo:REPO,branch:'main',token,isPrivate:true,userLogin:userLogin||OWNER}));
  $('token').value='';$('login').hidden=true;$('inside').hidden=false;
  const site=await request(`${API}/branches/site-assets`,token);if(!site.ok){$('app').hidden=true;say('私人阅读可用。完整词间正在迁移。');}else{$('app').hidden=false;say('');}
 }catch(e){say(e.message);$('login').hidden=false;$('inside').hidden=true;}
 finally{$('submit').disabled=false;}
}
$('form').addEventListener('submit',e=>{e.preventDefault();login($('token').value);});
$('logout').addEventListener('click',async()=>{try{await workerMessage('logout');localStorage.removeItem(KEY);location.reload();}catch(e){say(e.message);}});
window.addEventListener('storage',e=>{if(e.key===KEY&&!e.newValue)workerMessage('logout').finally(()=>location.reload());});
if(stored())login(stored());
