(function(){'use strict';
// Compatibility gate, not server authentication. No cross-context storage or Interaction Plugin needed.
var SESSION='kdb.msx.guard.direct.v2', TTL=12*60*60*1000;
function official(origin){return /^https?:\/\/(?:[a-z0-9-]+\.)*msx\.benzac\.de(?::(?:80|443))?$/i.test(String(origin||''));}
function contextOK(){
 if(window.top===window.self)return true;
 try{var a=location.ancestorOrigins;if(a&&a.length){for(var i=0;i<a.length;i++)if(!official(a[i]))return false;return true;}}catch(_){}
 try{return window.parent===window.top&&official(new URL(document.referrer).origin);}catch(_){return false;}
}
function reload(){try{var n=performance.getEntriesByType('navigation')[0];if(n)return n.type==='reload';}catch(_){}try{return performance.navigation.type===1;}catch(_){return false;}}
function clear(){try{sessionStorage.removeItem(SESSION);sessionStorage.removeItem('kdb.current');sessionStorage.removeItem('kdb.tvReturn902');}catch(_){}}
function admit(){
 if(!contextOK()||location.hash){clear();return false;}
 if(location.search==='?tv=1&msx=1'){
  // Storage is optional for first launch. Keep the compatibility marker if storage fails.
  try{sessionStorage.setItem(SESSION,String(Date.now()));history.replaceState(null,'',location.pathname);}catch(_){}
  return true;
 }
 if(location.search||!reload()){clear();return false;}
 try{var t=Number(sessionStorage.getItem(SESSION)),age=Date.now()-t;if(t>0&&age>=0&&age<TTL)return true;}catch(_){}
 clear();return false;
}
window.KDBMSXGuard={admit:admit,clear:clear};
})();