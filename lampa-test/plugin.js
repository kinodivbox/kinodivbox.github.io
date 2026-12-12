/* KinoDivBox Online 0.4.0-alpha | exact metadata ID resolver */
(function (w) {
  'use strict';
  if (w.__kdbLampaAlpha) return;
  w.__kdbLampaAlpha = true;
  var L = w.Lampa, d = w.document, registered = false, busy = false;
  // For a Lampa loader that evaluates scripts rather than loading a script tag,
  // set this to the HTTPS URL of the included player.html before publishing.
  var configuredDemo = '';
  var configuredEmbed = ''; // If Lampa evaluates scripts without currentScript, set your approved HTTPS iframe URL here.
  var script = d.currentScript;
  var demoURL = configuredDemo || (script && script.src ? new URL('player.html', script.src).href : '');
  var config = w.KDB_LAMPA_CONFIG || {};
  var registry = ['Alloha','Collaps','HDVB','VeoVeo','VideoSeeD','Kodik','Трейлер'];
  // Public plugin contains no provider credentials. The supplied iframe contains user-provided credentials; do not publish without reviewing them.
  var embedURL = config.embedURL || configuredEmbed || (script && script.src ? new URL('iframe.html',script.src).href : 'https://kinodivbox.github.io/lampa-test/iframe.html');
  function makeEmbed(card) {
    var id=kp(card); if(!id)return '';
    try {var u=new URL(embedURL);if((u.protocol!=='https:' && !(config.localTest===true && u.protocol==='http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname)))||u.username||u.password)return '';
      u.searchParams.set('id',id);u.searchParams.set('tv','1');u.searchParams.set('lampa','1');u.searchParams.delete('player');
      if(w.location && /^https?:$/.test(w.location.protocol))u.searchParams.set('parentOrigin',w.location.origin);
      return u.href;
    }catch(_){return '';}
  }
  // Only explicitly identified KP fields are accepted; a TMDB/CUB ID is never passed through as KP.
  function numeric(v) { return /^[1-9][0-9]{0,9}$/.test(String(v == null ? '' : v)) ? String(v) : ''; }
  function unique(values) { return values.filter(function(v,i,a){return v && a.indexOf(v)===i;}); }
  function explicitKP(card) {
    card=card||{}; var ext=card.external_ids||{}, source=String(card.source||'').toLowerCase();
    return unique([card.kinopoisk_id,card.kinopoiskId,card.kp_id,card.kpId,card.id_kp,ext.kinopoisk_id,ext.kp_id,
      (/^(kinopoisk|kp)$/.test(source)?card.id:'')].map(numeric));
  }
  function kp(card) {var ids=explicitKP(card);return ids.length===1?ids[0]:'';}
  function identifiers(card) {
    card=card||{}; var ext=card.external_ids||{}, source=String(card.source||'').toLowerCase();
    var types=unique([card.media_type,card.type,card.method].map(function(v){v=String(v||'').toLowerCase();return /^(tv|series|serial)$/.test(v)?'tv':/^(movie|film)$/.test(v)?'movie':'';}));
    var kind=types.length===1?types[0]:types.length>1?'':(card.first_air_date||card.number_of_seasons||card.seasons?'tv':card.release_date?'movie':card.name&&!card.title?'tv':card.title&&!card.name?'movie':'');
    var tmdb=unique([card.tmdb_id,card.tmdbId,ext.tmdb_id,source==='tmdb'?card.id:''].map(numeric));
    var imdb=unique([card.imdb_id,card.imdbId,ext.imdb_id].map(function(v){return /^tt[0-9]{5,12}$/.test(String(v||''))?String(v):'';}));
    if(tmdb.length>1||imdb.length>1)return {conflict:true};
    return {kind:kind,tmdb:kind&&tmdb[0]||'',imdb:imdb[0]||''};
  }
  var idCache=Object.create(null), cacheKey='kdb_lampa_kp_exact_v1', ttl=86400000;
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
  function notify(msg) { if (L.Noty && L.Noty.show) L.Noty.show(msg); }
  function restore(name) { try { L.Controller.toggle(name || 'content'); } catch (_) {} }
  function approvedURL(raw, origin, demo) {
    try { var u = new URL(raw); if (u.username || u.password || u.origin !== origin) return ''; if (u.protocol === 'https:' || (demo && (u.protocol === 'http:' || u.protocol === 'file:'))) return u.href; } catch (_) {} return '';
  }
  function options(card) {
    var out=[];
    if (config.demo === true && demoURL) {
      try { var u=new URL(demoURL), safe=approvedURL(u.href,u.origin,true);if(safe)out.push({title:'Тестовый источник',subtitle:'Демонстрационный ролик',url:safe,demo:true}); }catch(_){}
    } else {var url=makeEmbed(card);if(url)out.push({title:'KinoDivBox',url:url,demo:false});}
    return out;
  }
  function element(tag, cls, text) { var x=d.createElement(tag); if(cls)x.className=cls; if(text)x.textContent=text; return x; }
  function openFrame(item, card, previous) {
    var wrap=element('div','kdb-frame-wrap'), bar=element('div','kdb-frame-bar'), label=element('span','kdb-frame-label',item.title), back=element('button','selector kdb-back','← Закрыть плеер'), enter=element('button','selector kdb-enter','Управление плеером'), frame=element('iframe','kdb-frame');
    var closed=false, expected=new URL(item.url).origin;
    back.type='button'; enter.type='button'; frame.title='Плеер KinoDivBox'; frame.setAttribute('allow','fullscreen; autoplay; encrypted-media'); frame.setAttribute('allowfullscreen',''); frame.setAttribute('referrerpolicy','no-referrer'); frame.setAttribute('sandbox',item.demo?'allow-scripts allow-same-origin allow-presentation':'allow-scripts allow-same-origin allow-presentation allow-forms allow-popups'); frame.tabIndex=0;
    function cleanup() { if(closed)return false; closed=true; w.removeEventListener('message', message); frame.src='about:blank'; return true; }
    function close() { if(!cleanup())return; L.Modal.close(); restore(previous); }
    function message(e) { if(e.source!==frame.contentWindow || e.origin!==expected || !e.data)return; if(item.demo && e.data.type==='kdb-demo-back')back.focus(); else if(!item.demo && e.data.type==='kdb-lampa-close')close(); }
    function bind(button, fn) { button.addEventListener('click',fn); if(w.$)w.$(button).on('hover:enter',fn); }
    bind(back,close); bind(enter,function(){frame.focus(); try{frame.contentWindow.focus();}catch(_){} });
    bar.appendChild(label);bar.appendChild(enter);bar.appendChild(back);wrap.appendChild(bar);wrap.appendChild(frame);
    w.addEventListener('message',message);frame.src=item.url;
    try {L.Modal.open({title:card.title || card.name || 'KinoDivBox',html:w.$ ? w.$(wrap) : wrap,size:'full',align:'top',mask:false,onBack:close});}catch(e){cleanup();restore(previous);notify('Не удалось открыть окно плеера');return;}
    // If Lampa closes all windows externally, release iframe as well.
    if(w.MutationObserver){var obs=new MutationObserver(function(){if(!d.documentElement.contains(wrap)){cleanup();obs.disconnect();}});obs.observe(d.body,{childList:true,subtree:true});}
  }
  var currentCard=0;
  function choose(card, root, generation) {
    if(busy)return; busy=true;
    var previous='content', activity=null;
    try {var active=L.Controller.enabled();if(active&&active.name)previous=active.name;}catch(_){}
    try {activity=L.Activity&&L.Activity.active?L.Activity.active():null;}catch(_){}
    function stillHere(){try{return generation===currentCard&&d.documentElement.contains(root)&&(!activity||!L.Activity||!L.Activity.active||L.Activity.active()===activity);}catch(_){return false;}}
    function openResolved(c){
      if(!stillHere())return;var items=options(c);
      if(!items.length){notify('Не удалось подготовить адрес плеера');return;}
      if(!items[0].demo){openFrame(items[0],c,previous);return;}
      L.Select.show({title:'KinoDivBox · Выберите источник',items:items,onSelect:function(item){L.Select.close();openFrame(item,c,previous);},onBack:function(){restore(previous);}});
    }
    if(config.demo===true){openResolved(card);w.setTimeout(function(){busy=false;},220);return;}
    if(!kp(card))notify('KinoDivBox: определяем КП ID…');
    resolveKP(card).then(function(r){
      if(!stillHere())return;
      if(r.id){var resolved=Object.assign({},card,{kinopoisk_id:r.id});openResolved(resolved);return;}
      var messages={ambiguous:'Найдено несколько КП ID. Плеер не запущен.',missing:'В карточке нет подходящих внешних ID.', 'not-found':'Соответствие КП ID не найдено в базе.',network:'Сервис сопоставления ID недоступен. Повторите позже.'};
      notify(messages[r.status]||'Не удалось определить КП ID');
    }).catch(function(){if(stillHere())notify('Ошибка определения КП ID');}).then(function(){busy=false;});
  }
  function addButton(e) {
    if(!e || e.type!=='complite' || !e.object || !e.object.activity || !e.data || !e.data.movie)return;
    var root=e.object.activity.render();root=root && (root.nodeType?root:root[0]);if(!root || root.querySelector('.view--kdb-alpha'))return;
    var target=root.querySelector('.full-start-new__buttons, .full-start__buttons');if(!target)return;
    var btn=element('div','full-start__button selector view--kdb-alpha');btn.setAttribute('role','button');btn.tabIndex=0;
    btn.appendChild(element('span','kdb-mark','▶'));btn.appendChild(element('span','','Смотреть через KinoDivBox'));
    ++currentCard;var card=Object.assign({},e.data.movie);if(!card.source&&e.object.source)card.source=e.object.source;var action=function(){if(!busy)choose(card,root,++currentCard);};btn.addEventListener('click',action);if(w.$)w.$(btn).on('hover:enter',action);else btn.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();action();}});
    target.appendChild(btn);
  }
  function init(){if(registered)return;registered=true;var style=element('style');style.textContent='.view--kdb-alpha{color:#f2cd89;gap:.5em}.view--kdb-alpha.focus,.view--kdb-alpha:focus{background:#d8af65;color:#18120a;outline:2px solid #ffe3a4}.kdb-mark{margin-right:.4em}.kdb-frame-wrap{width:100%;background:#100e0c}.kdb-frame-bar{display:flex;align-items:center;gap:.6em;padding:.5em;flex-wrap:wrap}.kdb-frame-label{flex:1;color:#eac27c}.kdb-frame-bar button{background:#302619;color:#ffe0a0;border:1px solid #98733f;border-radius:.3em;padding:.45em .8em;font:inherit;cursor:pointer}.kdb-frame-bar button.focus,.kdb-frame-bar button:focus{outline:3px solid #f4cb7c;color:#15100a;background:#e4bb72}.kdb-frame{display:block;width:100%;height:72vh;border:0;background:#090909}';d.head.appendChild(style);L.Listener.follow('full',addButton);}
  if(config.testHooks===true)w.__kdbTest={kp:kp,options:options,registry:registry,makeEmbed:makeEmbed,resolveKP:resolveKP,identifiers:identifiers};
  if(!L||!L.Listener||!L.Select||!L.Modal||!L.Controller){w.__kdbLampaAlpha=false;return;}if(w.appready)init();else L.Listener.follow('app',function(e){if(e.type==='ready')init();});
})(window);
