'use strict';
(()=>{const key='cijian.github.auth.v1';function logout(){navigator.serviceWorker.controller?.postMessage({type:'logout'});location.replace(new URL('../../',location.href));}window.addEventListener('cijian:github-auth-changed',()=>{if(!localStorage.getItem(key))logout();});window.addEventListener('storage',e=>{if(e.key===key&&!e.newValue)logout();});})();
