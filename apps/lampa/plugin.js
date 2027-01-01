/* KinoDivBox Smart TV \xb7 Lampa 0.7 | Guard | TV cinema bridge + Smart ID Search */
(function (w) {
  'use strict';
  function lampaHost125(h){return /^(?:https?:\/\/(?:yumata\.github\.io|(?:www\.)?lampa\.(?:mx|app)|(?:[a-z0-9-]+\.)*msx\.benzac\.de)|https?:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]+)?)$/i.test(h);}
  var script=w.document.currentScript;
  if(script&&script.src){
   try{var source=new URL(script.src);if(source.origin!=='https://kinodivbox.github.io'||source.pathname!=='/apps/lampa/plugin.js')return;}catch(err){return;}
  }else if(!lampaHost125(w.location.origin)&&!isLampaAndroidAPK()&&w.location.protocol!=='file:')return;
  if (w.__kdbLampaBridge || w.__kdbLampaAlpha) return;
  var L=w.Lampa,d=w.document,registered=false,busy=false,modalOpen=false,currentCard=0,buttonObserver=null,returnUntil=0;
  if(!L||!L.Listener||!L.Modal||!L.Controller)return;
  w.__kdbLampaBridge=true;
  // Public historical site only. No provider credentials or separate embed player.
  var cinema='https://kinodivbox.github.io/apps/lampa/tv.html';
  function cinemaURL(id){if(!numeric(id))return '';var u=new URL(cinema);u.searchParams.set('id',id);u.searchParams.set('tv','1');return u.href;}
  function titleData(card){var title=String(card.title||card.name||'').trim().slice(0,200),original=String(card.original_title||card.original_name||'').trim().slice(0,200),year=String(card.release_date||card.first_air_date||card.year||'').match(/^(18|19|20)[0-9]{2}/);return {title:title||original,original:original,year:year?year[0]:''};}
  function searchURL(card){var t=titleData(card);if(!t.title||t.title.length<2)return '';var u=new URL(cinema);u.searchParams.set('tv','1');u.searchParams.set('kdbq',t.title);if(t.original&&t.original!==t.title)u.searchParams.set('kdbo',t.original);if(t.year)u.searchParams.set('kdby',t.year);var kind=identifiers(card).kind;if(kind)u.searchParams.set('kdbkind',kind);return u.href;}
  function cacheIdentity(card){var ids=identifiers(card);if(ids.conflict||explicitKP(card).length>1||(!ids.tmdb&&!ids.imdb))return '';return (ids.kind||'')+':'+ids.tmdb+':'+ids.imdb;}
  function selectionNonce(){try{var bytes=new Uint8Array(16);w.crypto.getRandomValues(bytes);return Array.from(bytes,function(n){return ('0'+n.toString(16)).slice(-2);}).join('');}catch(_){return '';}}

  // Only explicitly identified KP fields are accepted; a TMDB/CUB ID is never passed through as KP.
  function numeric(v) { return /^[1-9][0-9]{0,9}$/.test(String(v == null ? '' : v)) ? String(v) : ''; }
  function unique(values) { return values.filter(function(v,i,a){return v && a.indexOf(v)===i;}); }
  function explicitKP(card) {
    card=card||{}; var ext=card.external_ids||{}, source=String(card.source||'').toLowerCase();
    return unique([card.kinopoisk_id,card.kinopoiskId,card.kp_id,card.kpId,card.id_kp,ext.kinopoisk_id,ext.kp_id,ext.kinopoiskId,ext.kpId,
      (/^(kinopoisk|kp)$/.test(source)?card.id:'')].map(numeric));
  }
  function kp(card) {var ids=explicitKP(card);return ids.length===1?ids[0]:'';}
  function identifiers(card) {
    card=card||{}; var ext=card.external_ids||{}, source=String(card.source||'').toLowerCase();
    var types=unique([card.media_type,card.type,card.method].map(function(v){v=String(v||'').toLowerCase();return /^(tv|series|serial)$/.test(v)?'tv':/^(movie|film)$/.test(v)?'movie':'';}));
    var kind=types.length===1?types[0]:types.length>1?'':(card.first_air_date||card.number_of_seasons||card.seasons?'tv':card.release_date?'movie':card.name&&!card.title?'tv':card.title&&!card.name?'movie':'');
    var tmdb=unique([card.tmdb_id,card.tmdbId,ext.tmdb_id,ext.tmdbId,source==='tmdb'?card.id:''].map(numeric));
    var imdb=unique([card.imdb_id,card.imdbId,ext.imdb_id,ext.imdbId].map(function(v){return /^tt[0-9]{5,12}$/.test(String(v||''))?String(v):'';}));
    if(tmdb.length>1||imdb.length>1)return {conflict:true};
    return {kind:kind,tmdb:kind&&tmdb[0]||'',imdb:imdb[0]||''};
  }
  var idCache=Object.create(null), cacheKey='kdb_lampa_kp_exact_v2', ttl=86400000;
  try {var saved=JSON.parse(w.localStorage.getItem(cacheKey)||'{}');Object.keys(saved).slice(0,250).forEach(function(k){var x=saved[k];if(x&&numeric(x.id)&&Number.isFinite(x.time)&&Date.now()-x.time>=0&&Date.now()-x.time<ttl)idCache[k]=x;});}catch(_){}
  function remember(key,id){idCache[key]={id:id,time:Date.now()};var keys=Object.keys(idCache).sort(function(a,b){return idCache[b].time-idCache[a].time;});keys.slice(250).forEach(function(k){delete idCache[k];});try{w.localStorage.setItem(cacheKey,JSON.stringify(idCache));}catch(_){}}
  function result(id,status){return {id:id,status:status};}
  function resolveKP(card) {
    var direct=explicitKP(card);if(direct.length>1)return Promise.resolve(result('','ambiguous'));if(direct.length===1)return Promise.resolve(result(direct[0],'card'));
    var ids=identifiers(card);if(ids.conflict)return Promise.resolve(result('','ambiguous'));if(!ids.tmdb&&!ids.imdb)return Promise.resolve(result('','missing'));
    var key=(ids.kind||'')+':'+ids.tmdb+':'+ids.imdb, hit=idCache[key];if(hit&&Date.now()-hit.time<ttl&&Date.now()>=hit.time)return Promise.resolve(result(hit.id,'cache'));
    if(typeof w.fetch!=='function')return Promise.resolve(result('','network'));
    // Wikidata external identifiers; exact matches only, no title guesses. A distinct second KP means ambiguity.
    var pairs=[];if(ids.tmdb)pairs.push('(wdt:'+(ids.kind==='tv'?'P4983':'P4947')+' "'+ids.tmdb+'")');if(ids.imdb)pairs.push('(wdt:P345 "'+ids.imdb+'")');
    var query='PREFIX wdt: <http://www.wikidata.org/prop/direct/> SELECT DISTINCT ?kp WHERE { VALUES (?property ?external) { '+pairs.join(' ')+' } ?item ?property ?external; wdt:P2603 ?kp. } LIMIT 2';
    var url='https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(query);
    var controller=typeof w.AbortController==='function'?new w.AbortController():null, timer, expired=false;
    var request=new Promise(function(resolve,reject){timer=w.setTimeout(function(){expired=true;if(controller)controller.abort();reject(Error('timeout'));},8000);});
    var opts={credentials:'omit',mode:'cors',referrerPolicy:'no-referrer',headers:{Accept:'application/sparql-results+json'}};if(controller)opts.signal=controller.signal;
    var work=Promise.resolve().then(function(){return w.fetch(url,opts);}).then(function(r){if(!r.ok)throw Error('HTTP '+r.status);return r.json();}).then(function(data){
      if(!data||!data.results||!Array.isArray(data.results.bindings))throw Error('response');
      var rows=data.results.bindings, values=rows.map(function(x){return numeric(x&&x.kp&&x.kp.value);});if(values.some(function(x){return !x;}))throw Error('invalid identifier');
      var found=unique(values);if(found.length>1)return result('','ambiguous');if(!found.length)return result('','not-found');if(!expired)remember(key,found[0]);return result(found[0],'wikidata');
    });
    return Promise.race([request,work]).then(function(r){w.clearTimeout(timer);return r;},function(){w.clearTimeout(timer);return result('','network');});
  }
  function notify(msg){if(L.Noty&&L.Noty.show)L.Noty.show(msg);}
  function controllerName(){try{var c=L.Controller.enabled();return c&&c.name||'';}catch(_){return '';}}
  function activeActivity(){try{return L.Activity&&L.Activity.active?L.Activity.active():null;}catch(_){return null;}}
  function sameActivity(activity){return !activity||activeActivity()===activity;}
  function cardController(){return /^(content|full_start|full_descr|items_line)$/.test(controllerName());}
  function visible(node){return !!(node&&d.documentElement.contains(node)&&node.getClientRects().length&&(!node.closest||!node.closest('.hide,[hidden]')));}
  function restore(name,activity){returnUntil=Date.now()+650;if(!sameActivity(activity))return;try{if(controllerName()==='modal'||!controllerName()){if(L.Controller.clear)L.Controller.clear();L.Controller.toggle(name||'content');}}catch(_){} }

  function element(tag,cls,text){var x=d.createElement(tag);if(cls)x.className=cls;if(text)x.textContent=text;return x;}
  function bind(node,fn,valid){var last=0;function run(e){if(valid&&!valid(e))return;var now=Date.now();if(now-last<350)return;last=now;if(e&&e.preventDefault)e.preventDefault();fn();}node.addEventListener('click',function(e){if(e.isTrusted!==false)run(e);});node.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&!e.repeat){if(e.stopPropagation)e.stopPropagation();run(e);}});if(w.$)w.$(node).on('hover:enter',run);}

  // Android APK only: AndroidJS is the Lampa native bridge, not a generic Android UA.
  function isLampaAndroidAPK(){
    var ua=String(w.navigator&&w.navigator.userAgent||'');
    if(/\b(?:msx|media[ -]?station[ -]?x)\b/i.test(ua))return false;
    return !!w.AndroidJS||(/Android/i.test(ua)&&/\blampa_client\b/i.test(ua));
  }
  // Suspend Lampa's own saver independently of the Android screen wake lock.
  // Never write the user's screensaver settings; restore only a suspension we own.
  function lampaSaverSession(){
    var held=null,disposed=false;
    function stop(){var saver=held;held=null;if(saver){try{saver.enable();}catch(_){}}}
    function sync(active){
      if(disposed||!active){stop();return;}
      var saver=L.Screensaver;
      if(!saver||typeof saver.disable!=='function'||typeof saver.enable!=='function')return;
      if(held&&held!==saver)stop();
      if(saver.enabled===false)return;
      if(held===saver&&typeof saver.enabled!=='boolean')return;
      try{if(typeof saver.stop==='function')saver.stop();}catch(_){}
      try{saver.disable();held=saver;}catch(_){}
    }
    return {set:sync,dispose:function(){disposed=true;stop();}};
  }
  // Hold a screen wake lock only while this player session is visible. No synthetic input.
  function androidWakeSession(){
    var active=false,disposed=false,suspended=false,lock=null,pending=false,retry=0,saver=lampaSaverSession();
    function eligible(){return active&&!disposed&&!suspended&&d.visibilityState!=='hidden';}
    function release(s){if(s&&!s.released){try{Promise.resolve(s.release()).catch(function(){});}catch(_){}}}
    function clear(){if(retry){w.clearTimeout(retry);retry=0;}}
    function stop(){clear();var s=lock;lock=null;release(s);}
    function later(){if(eligible()&&!retry){retry=w.setTimeout(function(){retry=0;sync();},15000);}}
    function sync(){
      if(!eligible()){stop();return;}
      if(lock&&!lock.released||pending||retry)return;
      if(!w.navigator||!w.navigator.wakeLock||typeof w.navigator.wakeLock.request!=='function')return;
      pending=true;Promise.resolve().then(function(){if(!eligible())return null;return w.navigator.wakeLock.request('screen');}).then(function(s){
        pending=false;if(!s)return;if(!eligible()){release(s);return;}lock=s;
        if(s.addEventListener)s.addEventListener('release',function(){if(lock===s){lock=null;later();}},{once:true});
        if(s.released){lock=null;later();}
      },function(){pending=false;later();});
    }
    function visibility(){clear();saver.set(eligible());sync();}
    function hide(){suspended=true;saver.set(false);stop();}
    function show(){suspended=false;visibility();}
    d.addEventListener('visibilitychange',visibility);w.addEventListener('pagehide',hide);w.addEventListener('pageshow',show);
    return {set:function(v){if(disposed)return;active=!!v;saver.set(eligible());if(!active)stop();else sync();},dispose:function(){disposed=true;active=false;saver.dispose();stop();d.removeEventListener('visibilitychange',visibility);w.removeEventListener('pagehide',hide);w.removeEventListener('pageshow',show);}};
  }

  // Record the user's explicit launch request in Lampa's own history.
  // Use the original Lampa card, not the resolved KP ID; no timeline or viewed flag.
  function recordHistory(card){
    if(!card||!numeric(card.id))return false;
    try{if(!L.Favorite||typeof L.Favorite.add!=='function')return false;
      L.Favorite.add('history',Object.assign({},card));return true;
    }catch(_){return false;}
  }
  // APK playback: pause painting of the background, restore precisely our own classes.
  function smoothBackgroundSession(wrap){
    var hidden=[],active=false;
    function restore(){for(var i=0;i<hidden.length;i++)hidden[i].classList.remove('kdb-smooth-background070');hidden=[];active=false;}
    function set(on){if(!on){restore();return;}if(active)return;active=true;
      for(var node=wrap;node&&node!==d.body;node=node.parentElement){var parent=node.parentElement;if(!parent)break;
        for(var i=0;i<parent.children.length;i++){var sibling=parent.children[i];if(sibling===node||/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/i.test(sibling.tagName)||sibling.classList.contains('kdb-smooth-background070'))continue;
          sibling.classList.add('kdb-smooth-background070');hidden.push(sibling);
        }
      }
    }
    return {set:set,dispose:restore};
  }
  // Observe only the direct ancestor chain: no body-wide subtree work during APK playback.
  function watchCinemaRemoval(wrap,callback,local){
    if(!w.MutationObserver)return null;
    var observer=new w.MutationObserver(function(){if(!d.documentElement.contains(wrap))callback();});
    if(local&&d.documentElement.contains(wrap)){for(var n=wrap.parentElement;n;n=n.parentElement)observer.observe(n,{childList:true});}
    else observer.observe(d.body,{childList:true,subtree:true});
    return observer;
  }
  // KinoDivBox 12.5.5 \u2014 one loading surface for lookup and protected room startup.
  function splash255(label,cancel){
    var layer=element('div','kdb-load255'),box=element('div'),logo=element('img'),title=element('b','','KinoDivBox'),msg=element('div','',label),dots=element('div'),done=false,timer;
    layer.setAttribute('role','status');layer.setAttribute('aria-live','polite');
    logo.alt='';logo.src='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA1MTIgNTEyIj4KPGRlZnM+CjxyYWRpYWxHcmFkaWVudCBpZD0iYmciPjxzdG9wIHN0b3AtY29sb3I9IiMyOTIwNDYiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwOTBhMTMiLz48L3JhZGlhbEdyYWRpZW50Pgo8bGluZWFyR3JhZGllbnQgaWQ9InJpbSIgeDE9IjAiIHkxPSIuMSIgeDI9Ii45NSIgeTI9Ii43NSI+PHN0b3Agc3RvcC1jb2xvcj0iI2ZmZjVjNSIvPjxzdG9wIG9mZnNldD0iLjE4IiBzdG9wLWNvbG9yPSIjZmZiZTU0Ii8+PHN0b3Agb2Zmc2V0PSIuNDIiIHN0b3AtY29sb3I9IiNmYTkxY2IiLz48c3RvcCBvZmZzZXQ9Ii42MiIgc3RvcC1jb2xvcj0iI2E0NjhmZiIvPjxzdG9wIG9mZnNldD0iLjg1IiBzdG9wLWNvbG9yPSIjNDQ3ZGZmIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjNzllYWZmIi8+PC9saW5lYXJHcmFkaWVudD4KPGxpbmVhckdyYWRpZW50IGlkPSJlZGdlIiB4MT0iLjIiIHkxPSIwIiB4Mj0iLjc1IiB5Mj0iMSI+PHN0b3Agc3RvcC1jb2xvcj0iI2ZmZjRhZSIvPjxzdG9wIG9mZnNldD0iLjMiIHN0b3AtY29sb3I9IiNmZmFkNTUiLz48c3RvcCBvZmZzZXQ9Ii41OCIgc3RvcC1jb2xvcj0iI2RiN2JmZiIvPjxzdG9wIG9mZnNldD0iLjc4IiBzdG9wLWNvbG9yPSIjOTA1YWZmIi8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjNDZlN2ZmIi8+PC9saW5lYXJHcmFkaWVudD4KPGxpbmVhckdyYWRpZW50IGlkPSJsaWdodCIgeDE9Ii4yIiB5MT0iMCIgeDI9Ii41NSIgeTI9IjEiPjxzdG9wIHN0b3AtY29sb3I9IiNmZmZjZGQiLz48c3RvcCBvZmZzZXQ9Ii4zOCIgc3RvcC1jb2xvcj0iI2ZmZiIgc3RvcC1vcGFjaXR5PSIuMDQiLz48c3RvcCBvZmZzZXQ9Ii43NSIgc3RvcC1jb2xvcj0iIzE2MDA0YSIgc3RvcC1vcGFjaXR5PSIuNDUiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiNkN2Y2ZmYiIHN0b3Atb3BhY2l0eT0iLjkzIi8+PC9saW5lYXJHcmFkaWVudD4KPGZpbHRlciBpZD0iZ2xvdyIgeD0iLTYwJSIgeT0iLTYwJSIgd2lkdGg9IjIyMCUiIGhlaWdodD0iMjIwJSI+PGZlR2F1c3NpYW5CbHVyIHN0ZERldmlhdGlvbj0iMjYiLz48L2ZpbHRlcj4KPHBhdGggaWQ9Im1hcmsiIGZpbGwtcnVsZT0iZXZlbm9kZCIgZD0iTTEyNiAxMjBRMTI2IDU4IDE4MyA4OUw0MjQgMjIyUTQ4MyAyNTYgNDI0IDI5MEwxODMgNDIzUTEyNiA0NTQgMTI2IDM5MlpNMTk2IDE4N1ExOTYgMTc0IDIwOSAxODFMMzM1IDI1MFEzNDYgMjU2IDMzNSAyNjJMMjA5IDMzMVExOTYgMzM4IDE5NiAzMjVaIi8+CjwvZGVmcz4KPHJlY3Qgd2lkdGg9IjUxMiIgaGVpZ2h0PSI1MTIiIGZpbGw9InVybCgjYmcpIi8+CjxnIGlkPSJzeW1ib2wiPgo8dXNlIGhyZWY9IiNtYXJrIiBmaWxsPSJ1cmwoI3JpbSkiIGZpbHRlcj0idXJsKCNnbG93KSIgb3BhY2l0eT0iLjU1Ii8+Cjx1c2UgaHJlZj0iI21hcmsiIGZpbGw9InVybCgjcmltKSIgc3Ryb2tlPSJ1cmwoI2VkZ2UpIiBzdHJva2Utd2lkdGg9IjYiLz4KPHVzZSBocmVmPSIjbWFyayIgZmlsbD0idXJsKCNsaWdodCkiIG9wYWNpdHk9Ii44Ii8+CjxwYXRoIGQ9Ik0xMzIgMTE4UTEzMiA3MCAxODAgOTRMNDIyIDIyN1E0NjAgMjUwIDQzNCAyNzRMMzQyIDI1MiAxOTIgMTcyWiIgZmlsbD0idXJsKCNyaW0pIi8+CjxwYXRoIGQ9Ik0xMzIgMTE4UTEzMiA3MCAxODAgOTRMNDIyIDIyN1E0NjMgMjUxIDQzNCAyNzRRNDQ4IDI1NCA0MTUgMjM3TDE4MCAxMDRRMTQ1IDg1IDEzMiAxMThaIiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuNTgiLz4KPHBhdGggZD0iTTEzMyAxMzJMMTg5IDE4MlYzMjRMMTMzIDM4OVoiIGZpbGw9InVybCgjZWRnZSkiLz4KPHBhdGggZD0iTTEzNSAxMjRMMTUxIDE0OSAxNDAgMzcwIDEzNSAzODZaIiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuNDQiLz4KPHBhdGggZD0iTTEzNiAzOTdMMTk2IDM0MSA0MjEgMjgzIDE4MCA0MTZRMTQ2IDQzNSAxMzYgMzk3WiIgZmlsbD0idXJsKCNyaW0pIiBvcGFjaXR5PSIuNyIvPgo8cGF0aCBkPSJNMTQ0IDQxM1ExNjAgNDI3IDE4MSA0MTVMNDE2IDI4NSAxOTAgNDE3UTE2MCA0MzUgMTQ0IDQxM1oiIGZpbGw9IiNkZWZhZmYiIG9wYWNpdHk9Ii43Ii8+CjwvZz48L3N2Zz4K';
    for(var i=0;i<3;i++)dots.appendChild(element('i'));
    [logo,title,msg,dots].forEach(function(n){box.appendChild(n);});
    layer.appendChild(box);d.body.appendChild(layer);
    function back(e){
      if(done)return;
      if(e.type==='backbutton'||/^(Escape|BrowserBack|GoBack|Backspace|Back)$/.test(e.key)||[4,8,27,461,10009].indexOf(e.keyCode)>=0){
        e.preventDefault();e.stopImmediatePropagation();cancel(false);
      }
    }
    function arm(){w.clearTimeout(timer);timer=w.setTimeout(function(){cancel(true);},20000);}
    w.addEventListener('keydown',back,true);d.addEventListener('backbutton',back,true);arm();
    return {
      stage:function(text){if(!done){msg.textContent=text;arm();}},
      finish:function(fade){
        if(done)return;done=true;w.clearTimeout(timer);
        w.removeEventListener('keydown',back,true);d.removeEventListener('backbutton',back,true);
        function remove(){if(layer.parentNode)layer.parentNode.removeChild(layer);}
        if(fade){layer.style.pointerEvents='none';layer.style.opacity='0';w.setTimeout(remove,160);}else remove();
      }
    };
  }
  function openCinema(url,card,previous,trigger,fallback,load){
    if(modalOpen){load.finish();return;}modalOpen=true;
    load.stage(fallback?'\u041e\u0442\u043a\u0440\u044b\u0432\u0430\u0435\u043c \u043f\u043e\u0438\u0441\u043a\u2026':'\u041e\u0442\u043a\u0440\u044b\u0432\u0430\u0435\u043c \u043a\u0438\u043d\u043e\u0437\u0430\u043b\u2026');
    var wrap=element('div','kdb-cinema-wrap'),bar=element('div','kdb-cinema-bar'),back=element('button','selector kdb-cinema-action','\u2190 \u041d\u0430\u0437\u0430\u0434 \u0432 Lampa'),frame=element('iframe','kdb-cinema-frame');
    var activity=activeActivity(),closed=false,obs=null,modalRoot=null,ready=false,innerState="room",nonce='',key='',origin=new URL(cinema).origin,guardTicket=selectionNonce(),guardAnswered=false;
    if(!guardTicket){load.finish();modalOpen=false;notify('\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0441\u043e\u0437\u0434\u0430\u0442\u044c \u0437\u0430\u0449\u0438\u0449\u0451\u043d\u043d\u044b\u0439 \u0441\u0435\u0430\u043d\u0441 KinoDivBox.');restore(previous,activity);return;}
    var androidAPK=isLampaAndroidAPK();
    // The MSX launcher opens the web version of Lampa. Some TV engines omit MSX from their UA.
    var msxWeb=!androidAPK&&(/\b(msx|media[ -]?station[ -]?x)\b/i.test(w.navigator.userAgent||'')||/^https?:\/\/yumata\.github\.io\/lampa(?:\/|$)/i.test(w.location.href)||/^https?:\/\/(?:[a-z0-9-]+\.)*msx\.benzac\.de\//i.test(d.referrer||''));
    var edgePlayer=androidAPK||msxWeb,wake=androidAPK?androidWakeSession():null,smooth=edgePlayer?smoothBackgroundSession(wrap):null;
    var appliedPlayerState=null;
    function applyPlayerState(state){var playing=state==='player';if(modalRoot)modalRoot.classList.toggle('kdb-player-open',playing);if(smooth&&modalRoot)smooth.set(playing);if(wake&&appliedPlayerState!==playing)wake.set(playing);appliedPlayerState=playing;}
    var bridgeURL=new URL(url);if(androidAPK)bridgeURL.searchParams.set('kdbandroid','1');else if(msxWeb)bridgeURL.searchParams.set('kdbmsx','1');bridgeURL.searchParams.set('kdbembed','1');bridgeURL.searchParams.set('kdbhost',/^https?:$/.test(w.location.protocol)?w.location.origin:'null');bridgeURL.searchParams.set('kdbguard',guardTicket);url=bridgeURL.href;
    if(fallback){key=cacheIdentity(card);nonce=selectionNonce();if(nonce&&/^https?:$/.test(w.location.protocol)){var u=new URL(url);u.searchParams.set('kdbnonce',nonce);u.searchParams.set('kdbparent',w.location.origin);url=u.href;}else nonce='';}
    function receive(e){if(closed||e.origin!==origin||e.source!==frame.contentWindow)return;var m=e.data;if(!m)return;if(m.type==='kdb:guard:hello'){if(m.ticket!==guardTicket||!(/^[a-f0-9]{32}$/).test(m.challenge||''))return;try{frame.contentWindow.postMessage({type:'kdb:guard:allow',ticket:guardTicket,challenge:m.challenge},origin);guardAnswered=true;}catch(_){}return;}if(!guardAnswered)return;
    if(m.type==='kdb:lampa:switch'&&ready&&innerState==='room'&&numeric(m.id)&&[0,1,2].indexOf(m.index)>=0){
      var next=new URL(['https://kinodivbox.netlify.app/apps/lampa/tv.html','https://kinodivbox.github.io/apps/lampa/tv.html','https://kinodivbox.pages.dev/apps/lampa/tv'][m.index]);
      if(next.origin===origin)return;
      var fresh=selectionNonce();if(!fresh)return;
      if(bridgeURL.searchParams.get('id')&&bridgeURL.searchParams.get('id')!==numeric(m.id))return;
      next.searchParams.set('id',numeric(m.id));next.searchParams.set('tv','1');
      ['kdbandroid','kdbmsx','kdbhost','kdbembed'].forEach(function(k){if(bridgeURL.searchParams.has(k))next.searchParams.set(k,bridgeURL.searchParams.get(k))});
      next.searchParams.set('kdbguard',fresh);guardTicket=fresh;guardAnswered=false;origin=next.origin;ready=false;bridgeURL=next;nonce='';frame.src=next.href;
      w.setTimeout(function(){if(!closed&&!ready&&guardTicket===fresh){close();notify('Server unavailable: '+next.hostname)}},18000);return;
    }if(m.type==='kdb:lampa:viewport'){if(!edgePlayer||!modalRoot||innerState!=='player'||!Number.isSafeInteger(m.request)||m.request<0)return;applyPlayerState('player');try{frame.getBoundingClientRect();frame.contentWindow.postMessage({type:'kdb:lampa:viewport-ready',request:m.request},origin);}catch(_){}return;}if(m.type==='kdb:lampa:ready'){ready=true;if(modalRoot)modalRoot.classList.remove('kdb-wait255');load.finish(true);bar.hidden=true;back.tabIndex=-1;back.classList.remove('selector','focus');try{frame.focus();}catch(_){}return;}if(m.type==='kdb:lampa:state'&&/^(room|sources|player)$/.test(m.state)){innerState=m.state;applyPlayerState(innerState);back.textContent=innerState==='player'?'\u2715 \u0417\u0430\u043a\u0440\u044b\u0442\u044c \u043f\u043b\u0435\u0435\u0440':innerState==='sources'?'\u2190 \u041a \u043a\u0438\u043d\u043e\u0437\u0430\u043b\u0443':'\u2190 \u041d\u0430\u0437\u0430\u0434 \u0432 Lampa';back.setAttribute('aria-label',back.textContent);return;}if(m.type==='kdb:lampa:close'){close();return;}if(nonce&&m.type==='kdb:lampa:confirmed'&&m.nonce===nonce&&numeric(m.id)){if(key)remember(key,numeric(m.id));nonce='';}}
    w.addEventListener('message',receive);

    back.type='button';
    frame.title='\u041a\u0438\u043d\u043e\u0437\u0430\u043b KinoDivBox TV';frame.tabIndex=0;frame.setAttribute('allow','fullscreen *; autoplay; encrypted-media');frame.setAttribute('allowfullscreen','');frame.setAttribute('webkitallowfullscreen','');frame.setAttribute('mozallowfullscreen','');frame.setAttribute('referrerpolicy','no-referrer');
    // The cinema itself manages its own player frames and content restrictions.
    frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation allow-forms allow-popups');
    function cleanup(){if(closed)return false;closed=true;load.finish();if(modalRoot)modalRoot.classList.remove('kdb-wait255');modalOpen=false;returnUntil=Date.now()+650;if(obs)obs.disconnect();if(smooth)smooth.dispose();if(wake)wake.dispose();w.removeEventListener('message',receive);try{frame.blur();frame.src='about:blank';frame.remove();}catch(_){}return true;}
    function close(){if(!cleanup())return;try{var shown=L.Modal.render&&L.Modal.render(),node=shown&&(shown.nodeType?shown:shown[0]);if(!node||node===modalRoot||node.contains(wrap))L.Modal.close();}catch(_){}restore(previous,activity);}
    function goBack(){if(closed)return;if(ready){try{frame.contentWindow.postMessage({type:'kdb:lampa:back'},origin);}catch(_){}return;}close();}
    bind(back,goBack);bar.appendChild(back);wrap.appendChild(frame);wrap.appendChild(bar);
    // Keep an external, focusable Back button as a fallback outside the player iframe.
    back.addEventListener('keydown',function(e){if(e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();frame.focus();}else if(e.key==='Escape'||e.key==='BrowserBack'||e.key==='GoBack'){e.preventDefault();e.stopPropagation();goBack();}});
    load.abortRoom=close;frame.src=url;
    try{L.Modal.open({title:card.title||card.name||'KinoDivBox',html:w.$?w.$(wrap):wrap,size:'full',align:'top',mask:false,onBack:goBack});modalRoot=wrap.closest('.modal');if(modalRoot){modalRoot.classList.add('kdb-smarttv-modal');if(!ready)modalRoot.classList.add('kdb-wait255');if(edgePlayer){modalRoot.classList.add('kdb-android-apk');modalRoot.classList.toggle('kdb-player-open',innerState==='player');}for(var n=wrap.parentElement;n&&n!==modalRoot;n=n.parentElement)n.classList.add('kdb-cinema-path');applyPlayerState(innerState);}}catch(_){cleanup();restore(previous,activity);notify('\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u043a\u0438\u043d\u043e\u0437\u0430\u043b');return;}
    obs=watchCinemaRemoval(wrap,cleanup,edgePlayer&&!!modalRoot);
  }
  function choose(card,root,generation,trigger){
    if(busy||modalOpen||Date.now()<returnUntil||!cardController()||!visible(trigger))return;busy=true;trigger.setAttribute('aria-busy','true');var previous='content',activity=null;
    try{var active=L.Controller.enabled();if(active&&active.name)previous=active.name;}catch(_){}
    try{activity=L.Activity&&L.Activity.active?L.Activity.active():null;}catch(_){}
    function stillHere(){try{return generation===currentCard&&visible(root)&&visible(trigger)&&sameActivity(activity)&&cardController();}catch(_){return false;}}
    recordHistory(card);
    var cancelled=false,handed=false,released=false;
    function release(){if(released)return;released=true;busy=false;trigger.removeAttribute('aria-busy');}
    var load=splash255(kp(card)?'\u041f\u043e\u0434\u0433\u043e\u0442\u0430\u0432\u043b\u0438\u0432\u0430\u0435\u043c \u043a\u0438\u043d\u043e\u0437\u0430\u043b\u2026':'\u0418\u0449\u0435\u043c \u0444\u0438\u043b\u044c\u043c\u2026',function(timeout){
      cancelled=true;load.finish();release();
      if(load.abortRoom)load.abortRoom();
      if(timeout)notify('\u041a\u0438\u043d\u043e\u0437\u0430\u043b \u043d\u0435 \u043e\u0442\u0432\u0435\u0447\u0430\u0435\u0442. \u041f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437.');
    });
    Promise.resolve().then(function(){return resolveKP(card);}).then(function(r){if(cancelled||!stillHere())return;if(r.id){openCinema(cinemaURL(r.id),card,previous,trigger,false,load);handed=true;return;}
      var fallback=searchURL(card);if(fallback){openCinema(fallback,card,previous,trigger,true,load);handed=true;return;}
      var messages={ambiguous:'\u041d\u0430\u0439\u0434\u0435\u043d\u043e \u043d\u0435\u0441\u043a\u043e\u043b\u044c\u043a\u043e \u041a\u041f ID. \u041a\u0438\u043d\u043e\u0437\u0430\u043b \u043d\u0435 \u0437\u0430\u043f\u0443\u0449\u0435\u043d.',missing:'\u0412 \u043a\u0430\u0440\u0442\u043e\u0447\u043a\u0435 \u043d\u0435\u0442 \u043f\u043e\u0434\u0445\u043e\u0434\u044f\u0449\u0438\u0445 \u0432\u043d\u0435\u0448\u043d\u0438\u0445 ID.','not-found':'\u0421\u043e\u043e\u0442\u0432\u0435\u0442\u0441\u0442\u0432\u0438\u0435 \u041a\u041f ID \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d\u043e \u0432 \u0431\u0430\u0437\u0435.',network:'\u0421\u0435\u0440\u0432\u0438\u0441 \u0441\u043e\u043f\u043e\u0441\u0442\u0430\u0432\u043b\u0435\u043d\u0438\u044f ID \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d. \u041f\u043e\u0432\u0442\u043e\u0440\u0438\u0442\u0435 \u043f\u043e\u0437\u0436\u0435.'};notify(messages[r.status]||'\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u043f\u0440\u0435\u0434\u0435\u043b\u0438\u0442\u044c \u041a\u041f ID');
    }).catch(function(){if(load.abortRoom)load.abortRoom();if(!cancelled&&stillHere())notify('\u041e\u0448\u0438\u0431\u043a\u0430 \u043e\u0442\u043a\u0440\u044b\u0442\u0438\u044f \u043a\u0438\u043d\u043e\u0437\u0430\u043b\u0430');}).then(function(){if(!handed)load.finish();release();});
  }
  function addButton(e){
    if(!e||e.type!=='complite'||!e.object||!e.object.activity||!e.data||!e.data.movie)return;
    var root=e.object.activity.render();root=root&&(root.nodeType?root:root[0]);if(!root)return;if(root.querySelector('.view--kdb-tv'))return;if(buttonObserver){buttonObserver.disconnect();buttonObserver=null;}
    var target=root.querySelector('.full-start-new__buttons, .full-start__buttons');if(!target)return;target=target.querySelector('.buttons--container')||target;
    // Native Lampa markup: svg followed by span; independent of other plugins.
    var btn=element('div','full-start__button selector view--kdb-tv');btn.setAttribute('role','button');btn.setAttribute('aria-label','\u0421\u043c\u043e\u0442\u0440\u0435\u0442\u044c \u0447\u0435\u0440\u0435\u0437 KinoDivBox');btn.setAttribute('title','\u0421\u043c\u043e\u0442\u0440\u0435\u0442\u044c \u0447\u0435\u0440\u0435\u0437 KinoDivBox');btn.tabIndex=0;
    var ns='http://www.w3.org/2000/svg',svg=d.createElementNS(ns,'svg'),path=d.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d','M7 3.8 21 12 7 20.2Z');path.setAttribute('fill','currentColor');svg.appendChild(path);btn.appendChild(svg);btn.appendChild(element('span','kdb-tv-caption','\u0421\u043c\u043e\u0442\u0440\u0435\u0442\u044c \u0432 KinoDivBox'));
    ++currentCard;var card=Object.assign({},e.data.movie), seed=e.object.card||{};
    if(!card.source&&e.object.source)card.source=e.object.source;
    if(!card.method&&e.object.method)card.method=e.object.method;
    // Preserve explicit IDs supplied by the initial card even if full metadata omitted them.
    var supplied=unique(explicitKP(card).concat(explicitKP(seed)));if(supplied.length===1){card.kinopoisk_id=supplied[0];}else if(supplied.length>1){card.kinopoisk_id=supplied[0];card.kp_id=supplied[1];}
    ['imdb_id','imdbId','tmdb_id','tmdbId','original_title','original_name','release_date','first_air_date','year'].forEach(function(k){if(!card[k]&&seed[k])card[k]=seed[k];});
    if(!card.tmdb_id&&String(seed.source||'').toLowerCase()==='tmdb'&&numeric(seed.id))card.tmdb_id=numeric(seed.id);

    var ownerActivity=activeActivity();
    bind(btn,function(){if(!busy&&!modalOpen)choose(card,root,++currentCard,btn);},function(e){
      if(busy||modalOpen||Date.now()<returnUntil||!sameActivity(ownerActivity)||!cardController()||!visible(root)||!visible(btn))return false;
      if(e&&e.type==='hover:enter')return btn.classList.contains('focus')||d.activeElement===btn;
      if(e&&e.type==='keydown')return d.activeElement===btn&&!e.repeat;
      return true;
    });
    function first(){if(target.firstElementChild!==btn)target.insertBefore(btn,target.firstChild);}
    first();if(w.MutationObserver){var observer=new w.MutationObserver(function(){if(!d.documentElement.contains(root)){observer.disconnect();if(buttonObserver===observer)buttonObserver=null;return;}if(target.contains(btn))first();});buttonObserver=observer;observer.observe(target,{childList:true});}

  }
  function init(){if(registered)return;registered=true;var style=element('style');style.textContent=' .full-start__button.view--kdb-tv{display:inline-flex!important;align-items:center!important;justify-content:center;flex:0 0 auto!important;order:-999!important;width:auto!important;min-width:8.5em;max-width:none!important;height:auto;min-height:2.8em;padding:.35em .8em!important;box-sizing:border-box;gap:.45em;background:#302519!important;border:1px solid #d4ae65;color:#f8dfaf!important;white-space:nowrap;cursor:pointer;opacity:1!important}.view--kdb-tv>svg{display:block!important;width:1.35em!important;height:1.35em!important;flex:none;color:inherit}.view--kdb-tv>span.kdb-tv-caption{display:block!important;visibility:visible!important;opacity:1!important;color:inherit!important;font-size:1em!important;width:auto!important;max-width:none!important;overflow:visible!important;margin:0!important;white-space:nowrap}.view--kdb-tv.focus,.view--kdb-tv:focus,.view--kdb-tv:hover{background:#e2bb72!important;color:#19130b!important;outline:2px solid #fff0c8;outline-offset:-2px}.view--kdb-tv[aria-busy=true]{opacity:.75!important}.kdb-cinema-wrap{width:100%;background:#100e0c}.kdb-cinema-bar{display:flex;justify-content:center;align-items:center;padding:.45em}.kdb-cinema-bar[hidden]{display:none!important}.kdb-cinema-label{flex:1;color:#eac27c}.kdb-cinema-action{font:inherit;background:#302619;color:#ffe0a0;border:1px solid #98733f;border-radius:.35em;padding:.45em .7em;cursor:pointer}.kdb-cinema-action.focus,.kdb-cinema-action:focus{outline:2px solid #f4cb7c;color:#15100a;background:#e4bb72}.kdb-cinema-wrap{display:flex;flex-direction:column;height:calc(100vh - 5em);min-height:0;overflow:hidden}.kdb-cinema-frame{display:block;flex:1 1 auto;width:100%;height:100%;min-height:0;border:0;background:#090909}.kdb-cinema-bar{flex:0 0 auto;justify-content:flex-end;padding:.2em .5em}.kdb-smarttv-modal .modal__head{padding:.25em .65em!important;margin:0!important}.kdb-smarttv-modal .modal__title{font-size:1.05em!important}.kdb-smarttv-modal .modal__content{width:100%!important;max-width:none!important}.kdb-smarttv-modal .modal__body{padding:0!important}.kdb-smarttv-modal .scroll__content{max-height:none!important}.kdb-smarttv-modal.kdb-player-open .modal__head,.kdb-smarttv-modal.kdb-player-open .head-backward{display:none!important}.kdb-smarttv-modal.kdb-player-open .kdb-cinema-bar{display:none!important}.kdb-smarttv-modal.kdb-player-open .kdb-cinema-wrap{height:calc(100vh - .5em)}@supports(height:1dvh){.kdb-smarttv-modal .kdb-cinema-wrap{height:calc(100dvh - 5em)}.kdb-smarttv-modal.kdb-player-open .kdb-cinema-wrap{height:calc(100dvh - .5em)}} .kdb-smarttv-modal{position:fixed!important;top:0!important;right:0!important;bottom:0!important;left:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;box-sizing:border-box!important;display:flex!important;flex-direction:column!important;overflow:hidden!important;transform:none!important;background:#090909!important}.kdb-smarttv-modal .kdb-cinema-path{position:relative!important;display:flex!important;flex-direction:column!important;flex:1 1 0!important;min-height:0!important;min-width:0!important;height:auto!important;max-height:none!important;width:100%!important;max-width:none!important;padding:0!important;margin:0!important;overflow:hidden!important;transform:none!important;box-sizing:border-box!important}.kdb-smarttv-modal .modal__head{flex:0 0 auto!important;min-height:0!important;background:#14120f!important}.kdb-smarttv-modal .kdb-cinema-wrap,.kdb-smarttv-modal.kdb-player-open .kdb-cinema-wrap{flex:1 1 0!important;height:auto!important;min-height:0!important;max-height:none!important;width:100%!important;overflow:hidden!important;background:#090909!important}.kdb-smarttv-modal .kdb-cinema-frame{display:block!important;flex:1 1 0!important;height:0!important;min-height:0!important;width:100%!important;max-width:100%!important;border:0!important;margin:0!important}.kdb-smarttv-modal .kdb-cinema-bar[hidden]{display:none!important}.kdb-smarttv-modal .scroll__bar{display:none!important} .kdb-smarttv-modal.kdb-android-apk.kdb-player-open,.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-path{padding:0!important;margin:0!important;border:0!important;border-radius:0!important;background:#000!important;}.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-wrap,.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-frame{width:100%!important;max-width:none!important;min-height:0!important;padding:0!important;margin:0!important;border:0!important;border-radius:0!important;}';style.textContent+="\n/* Android APK only: one unanimated, edge-to-edge surface before provider navigation. */\n.kdb-smarttv-modal.kdb-android-apk.kdb-player-open,.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-path,.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-wrap,.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-frame{animation:none!important;transition:none!important;transform:none!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important;border-radius:0!important;}\n.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-wrap{position:relative!important;flex:1 1 0!important;min-height:0!important;height:auto!important;overflow:hidden!important;}\n.kdb-smarttv-modal.kdb-android-apk.kdb-player-open .kdb-cinema-frame{position:absolute!important;top:0!important;left:0!important;right:0!important;bottom:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;display:block!important;}\n.kdb-smooth-background070,.kdb-smooth-background070 *{visibility:hidden!important;animation-play-state:paused!important;transition:none!important;}\n";style.textContent+=".kdb-load255{position:fixed;top:0;bottom:0;right:0;left:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;text-align:center;background:rgba(4,6,16,.68);transition:opacity .14s ease;pointer-events:auto;font:normal 3vmin/1.3 system-ui,sans-serif;color:#f5f4ff}\n.kdb-load255>div{box-sizing:border-box;width:21em;max-width:92vw;padding:1em .45em 1.65em;border-radius:2em;border:.11em solid transparent;background:linear-gradient(145deg,#191928,#0a0c18) padding-box,linear-gradient(135deg,#ffdb80,#fe8dcc,#ac79ff,#80deff) border-box;box-shadow:0 .7em 2.4em #02041088}\n.kdb-load255 img{display:block;width:10.4em;height:10.4em;margin:-.35em auto -.75em;transform:translateX(-4%)}\n.kdb-load255 b{display:block;font:bold 2.32em/1.25 system-ui,sans-serif;color:#fbd499;margin:0 auto .34em;letter-spacing:-.03em}\n@supports (-webkit-background-clip:text){.kdb-load255 b{background:linear-gradient(104deg,#ffdb92 15%,#ff98c8 38%,#b687ff 58%,#83dbff 85%);-webkit-background-clip:text;-webkit-text-fill-color:transparent}}\n.kdb-load255 i{display:inline-block;width:.57em;height:.57em;border-radius:50%;margin:1em .38em 0;color:#ffcb78;background:currentColor;box-shadow:0 0 .58em currentColor;animation:kdbPulse255 1.15s ease-in-out infinite}\n.kdb-load255 i:nth-child(2){color:#ef79ff;animation-delay:.17s}\n.kdb-load255 i:nth-child(3){color:#79cdff;animation-delay:.34s}\n@keyframes kdbPulse255{0%,68%,100%{opacity:.55;transform:scale(.85)}34%{opacity:1;transform:scale(1.25)}}\n@media(orientation:portrait){.kdb-load255{font-size:4vmin}}\n@media(prefers-reduced-motion:reduce){.kdb-load255 i{animation:none}.kdb-load255{transition:none}}\n.kdb-smarttv-modal.kdb-wait255{opacity:0!important;pointer-events:none!important}\n.kdb-load255 img{margin-bottom:-.25em;-webkit-mask-image:radial-gradient(ellipse,#000 61%,transparent 71%);mask-image:radial-gradient(ellipse,#000 61%,transparent 71%)}\n";d.head.appendChild(style);L.Listener.follow('full',addButton);}
  if(w.appready)init();else L.Listener.follow('app',function(e){if(e.type==='ready')init();});
})(window);
