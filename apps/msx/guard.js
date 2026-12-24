(function(){'use strict';
// Compatibility gate only: this is not server-side authentication.
var SESSION='kdb.msx.guard.direct.v2', TTL=12*60*60*1000, reason='MSX-00';
function official(origin){return /^https?:\/\/(?:[a-z0-9-]+\.)*msx\.benzac\.de(?::(?:80|443))?$/i.test(String(origin||''));}
function contextOK(){
 if(window.top===window.self)return true;
 try{var a=location.ancestorOrigins;if(a&&a.length){var trusted=false;for(var i=0;i<a.length;i++){if(official(a[i]))trusted=true;else if(a[i]!==location.origin)return false;}return trusted;}}catch(_){}
 try{return window.parent===window.top&&official(new URL(document.referrer).origin);}catch(_){return false;}
}
function reload(){try{var n=performance.getEntriesByType('navigation')[0];if(n)return n.type==='reload';}catch(_){}try{return performance.navigation.type===1;}catch(_){return false;}}
function clear(){try{sessionStorage.removeItem(SESSION);sessionStorage.removeItem('kdb.current');sessionStorage.removeItem('kdb.tvReturn902');}catch(_){}}
function deny(code){reason=code;return false;}
function admit(){
 if(location.origin!=='https://kinodivbox.github.io'||!/^\/apps\/msx\/cinema(?:\.html)?$/.test(location.pathname))return deny('MSX-05');
 // Only the explicit launcher marker (or the exact legacy pair in either order) is accepted.
 // No content ID, title or additional parameters are permitted.
 if(!contextOK())return deny('MSX-02');
 if(location.hash)return deny('MSX-03');
 var q=String(location.search||'');
 if(q==='?msx=1'||q==='?tv=1&msx=1'||q==='?msx=1&tv=1'){
  try{sessionStorage.setItem(SESSION,String(Date.now()));history.replaceState(null,'',location.pathname);}catch(_){}
  reason='OK';return true;
 }
 if(q)return deny('MSX-03');
 if(!reload())return deny('MSX-01');
 try{var t=Number(sessionStorage.getItem(SESSION)),age=Date.now()-t;if(t>0&&age>=0&&age<TTL){reason='OK';return true;}}catch(_){}
 return deny('MSX-04');
}
window.KDBMSXGuard={admit:admit,clear:clear,reason:function(){return reason;}};
})();