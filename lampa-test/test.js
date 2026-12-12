const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/plugin.js','utf8');
function init(config={}){const w={document:{currentScript:{src:'https://example.test/lampa/plugin.js'}},location:{protocol:'https:',origin:'https://lampa.example'},KDB_LAMPA_CONFIG:{testHooks:true,...config}};vm.runInNewContext(code,{window:w,URL});return w.__kdbTest;}
let t=init();assert.deepEqual(Array.from(t.registry),['Alloha','Collaps','HDVB','VeoVeo','VideoSeeD','Kodik','Трейлер']);assert.equal(t.kp({id:42,source:'tmdb'}),'');assert.equal(t.kp({id:42,source:'kinopoisk'}),'42');assert.equal(t.kp({kp_id:'42x'}),'');let u=new URL(t.makeEmbed({kp_id:'42'}));assert.equal(u.pathname,'/lampa/iframe.html');assert.equal(u.searchParams.get('id'),'42');assert.equal(u.searchParams.get('lampa'),'1');assert.equal(u.searchParams.get('tv'),'1');assert.equal(u.searchParams.get('parentOrigin'),'https://lampa.example');assert.equal(init({embedURL:'javascript:alert(1)'}).makeEmbed({kp_id:'42'}),'');assert.equal(init({demo:true}).options({})[0].demo,true);console.log('PASS: plugin registry, KP validation, iframe parameters, URL validation, demo mode');
async function resolverTests(){
 function instance(fetcher,store={}){const w={document:{currentScript:{src:'https://example.test/lampa/plugin.js'}},location:{protocol:'https:',origin:'https://lampa.example'},KDB_LAMPA_CONFIG:{testHooks:true},fetch:fetcher,setTimeout,clearTimeout,AbortController,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v}};vm.runInNewContext(code,{window:w,URL});return w.__kdbTest;}
 const response=ids=>({ok:true,json:async()=>({results:{bindings:ids.map(value=>({kp:{value}}))}})});
 let calls=[];const store={};const f=async url=>{calls.push(new URL(url).searchParams.get('query'));return response(['251733']);};let r=instance(f,store);
 assert.equal((await r.resolveKP({kinopoisk_id:55,id:12,source:'tmdb'})).id,'55');assert.equal(calls.length,0);
 assert.equal((await r.resolveKP({kp_id:55,kinopoisk_id:56})).status,'ambiguous');
 const movie={id:157336,source:'tmdb',media_type:'movie',imdb_id:'tt0816692'};
 assert.equal((await r.resolveKP(movie)).id,'251733');assert.match(calls[0],/P4947 "157336"/);assert.match(calls[0],/P345 "tt0816692"/);
 assert.equal((await r.resolveKP(movie)).status,'cache');assert.equal(calls.length,1);assert.equal((await instance(f,store).resolveKP(movie)).status,'cache');
 assert.equal((await r.resolveKP({id:1399,source:'tmdb',name:'Series',first_air_date:'2011-01-01'})).id,'251733');assert.match(calls[1],/P4983 "1399"/);
 assert.equal((await r.resolveKP({id:42,source:'cub',imdb_id:'tt1234567'})).id,'251733');assert.doesNotMatch(calls[2],/P4947|P4983/);
 assert.equal((await r.resolveKP({id:42,source:'cub',title:'Unknown'})).status,'missing');
 assert.equal((await r.resolveKP({id:42,source:'tmdb'})).status,'missing');
 assert.equal((await r.resolveKP({tmdb_id:8,source:'tmdb',id:9,media_type:'tv'})).status,'ambiguous');
 assert.equal((await instance(async()=>response(['111','222'])).resolveKP(movie)).status,'ambiguous');
 assert.equal((await instance(async()=>response([])).resolveKP(movie)).status,'not-found');
 assert.equal((await instance(async()=>response(['bad'])).resolveKP(movie)).status,'network');
 assert.equal((await instance(async()=>{throw Error('offline')}).resolveKP(movie)).status,'network');
 assert.equal((await instance(async()=>({ok:false,status:429})).resolveKP(movie)).status,'network');
 assert.equal((await instance(async()=>response(['111','111'])).resolveKP(movie)).id,'111');
 assert.equal(new URL(r.makeEmbed({...movie,kinopoisk_id:'251733'})).searchParams.get('id'),'251733');
 console.log('PASS: explicit ID, movie, series, IMDb, persistent cache, missing, ambiguous, invalid, network, rate limit, duplicates, final iframe ID');
}
resolverTests().catch(e=>{console.error(e);process.exitCode=1;});
