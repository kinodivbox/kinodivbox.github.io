(function(){'use strict';
var PREFIX='kdb.msx.guard.ticket.', SESSION='kdb.msx.guard.session', TTL=90000, SESSION_TTL=12*60*60*1000;
function official(origin){return /^https?:\/\/(?:[a-z0-9-]+\.)*msx\.benzac\.de(?::(?:80|443))?$/i.test(String(origin||''));}
function framedByMSX(){
 if(window.top===window.self)return false;
 try{var a=location.ancestorOrigins;if(a&&a.length){for(var i=0;i<a.length;i++)if(!official(a[i]))return false;return true;}}catch(e){}
 try{if(window.parent!==window.top)return false;return official(new URL(document.referrer).origin);}catch(e){return false;}
}
function contextOK(){return window.top===window.self||framedByMSX();}
function fresh(v,limit){return typeof v==='number'&&isFinite(v)&&v<=Date.now()+5000&&Date.now()-v<=limit;}
function token(){var a=new Uint8Array(24),s='';crypto.getRandomValues(a);for(var i=0;i<a.length;i++)s+=('0'+a[i].toString(16)).slice(-2);return s;}
function issue(){if(!framedByMSX())throw Error('MSX context');var t=token(),now=Date.now();for(var i=localStorage.length-1;i>=0;i--){var k=localStorage.key(i);if(k&&k.indexOf(PREFIX)===0&&!fresh(Number(localStorage.getItem(k)),TTL))localStorage.removeItem(k);}localStorage.setItem(PREFIX+t,String(now));return t;}
function navReload(){try{var n=performance.getEntriesByType('navigation')[0];if(n)return n.type==='reload';}catch(e){}try{return performance.navigation.type===1;}catch(e){return false;}}
function clear(){try{sessionStorage.removeItem(SESSION);sessionStorage.removeItem('kdb.current');sessionStorage.removeItem('kdb.tvReturn902');}catch(e){}}
function admit(){try{
 if(!contextOK()||location.search){clear();return false;}
 var m=/^#launch=([a-f0-9]{48})$/.exec(location.hash);
 if(m){clear();var k=PREFIX+m[1],raw=localStorage.getItem(k);localStorage.removeItem(k);if(raw===null||!fresh(Number(raw),TTL))return false;sessionStorage.setItem(SESSION,String(Date.now()));history.replaceState(null,'',location.pathname);return true;}
 if(location.hash||!navReload()||!fresh(Number(sessionStorage.getItem(SESSION)),SESSION_TTL)){clear();return false;}
 return true;
 }catch(e){clear();return false;}}
window.KDBMSXGuard={issue:issue,admit:admit,clear:clear,framedByMSX:framedByMSX};
})();