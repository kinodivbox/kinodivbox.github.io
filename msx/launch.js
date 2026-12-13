(function(){'use strict';
if(!window.KDBMSXGuard||!KDBMSXGuard.framedByMSX()||typeof TVXPluginTools==='undefined'||typeof TVXInteractionPlugin==='undefined')return;
function Handler(){this.init=function(){};this.ready=function(){};this.handleEvent=function(){};this.handleData=function(){};this.handleRequest=function(id,data,callback){
 if(id!=='kdb-open'){callback(null);return;}
 try{var ticket=KDBMSXGuard.issue();callback({action:'link:'+location.origin+'/msx/cinema.html#launch='+ticket});}
 catch(e){callback({action:'error:Не удалось открыть KinoDivBox. Перезапустите MSX и проверьте настройки хранения данных.'});}
};}
TVXPluginTools.onReady(function(){TVXInteractionPlugin.setupHandler(new Handler());TVXInteractionPlugin.init();});
})();