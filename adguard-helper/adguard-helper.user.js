// ==UserScript==
// @name         AdGuard Helper
// @namespace    https://github.com/NAEGYEIN/N-Scripts/adguard-helper
// @version      0.2.1
// @description  Unofficial companion for public Bilibili playback interruptions, with on-demand diagnostics.
// @description:ko AdGuard 비공식 보완: 비리비리 일반 공개 영상 재생 중단 대응 및 필요 시 1회 진단.
// @match        https://www.bilibili.com/video/*
// @match        https://www.bilibili.com/*/video/*
// @run-at       document-start
// @sandbox      raw
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @noframes
// @homepageURL  https://github.com/NAEGYEIN/N-Scripts/tree/main/adguard-helper
// @supportURL   https://github.com/NAEGYEIN/N-Scripts/issues
// @updateURL    https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.meta.js
// @downloadURL  https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.user.js
// ==/UserScript==

(function boot(w,d) {
  'use strict';

  const VERSION='0.2.1';
  const instanceKey=Symbol.for('naegyein.adguard-helper.instance');
  const diagSessionKey='naegyein.adguard-helper.diag.v1';
  const DIAG_TTL_MS=30*60*1000;
  const MAX_DIAG_EVENTS=240;
  const PLAYER='.bpx-player-container, #bilibili-player, #playerWrap';
  const LOGIN='.bili-mini-mask, .bili-mini-login-mask, .bili-login-v2-mask, .bili-mini-login, .bili-login-v2-container, .passport-login-pop';
  const CLOSE='.bili-mini-close-icon, .bili-login-close, .bili-mini-login-close, .bili-login-v2-close, .passport-login-close, button[aria-label="关闭"], button[aria-label="Close"]';
  const INPUT_MS=1800, WINDOW_MS=2000, COOLDOWN_MS=8000;
  const videoPath=/^\/(?:[^/]+\/)?video\//;
  const now=()=>w.performance.now();
  const inScope=()=>w.location.origin==='https://www.bilibili.com'&&videoPath.test(w.location.pathname);
  const log=message=>w.console.info('[AdGuard Helper] [Bilibili]',message);

  if(w.top!==w||!inScope()||w[instanceKey])return;
  w[instanceKey]=true;

  function readDiagSession(){
    try{
      const raw=w.sessionStorage.getItem(diagSessionKey);
      if(!raw)return null;
      const value=JSON.parse(raw);
      if(!value||value.v!==1||!Number.isFinite(value.startedAt)||Date.now()-value.startedAt>DIAG_TTL_MS){
        w.sessionStorage.removeItem(diagSessionKey);
        return null;
      }
      return value;
    }catch(_){return null;}
  }

  function beginDiagSession(){
    try{
      w.sessionStorage.setItem(diagSessionKey,JSON.stringify({v:1,startedAt:Date.now()}));
      w.location.reload();
    }catch(_){log('diagnostic-start-failed');}
  }

  function clearDiagSession(){
    try{w.sessionStorage.removeItem(diagSessionKey);}catch(_){}
  }

  function routeInfo(){
    const m=w.location.pathname.match(/^\/([^/]+)\/video\//);
    return {kind:'video',locale:m?m[1]:'default'};
  }

  function sanitizeStack(stack){
    if(!stack)return null;
    return String(stack).split('\n').slice(0,12).map(line=>line.replace(/https?:\/\/[^\s)]+/g,raw=>{
      const suffix=(raw.match(/:\d+:\d+$/)||[''])[0];
      const clean=suffix?raw.slice(0,-suffix.length):raw;
      try{
        const u=new URL(clean);
        if(u.hostname==='www.bilibili.com')return u.origin+'/[page]'+suffix;
        const parts=u.pathname.split('/').filter(Boolean);
        return u.origin+'/'+(parts.at(-1)||'[resource]')+suffix;
      }catch(_){return '[url]'+suffix;}
    })).join('\n');
  }

  function mediaState(v){
    if(!(v instanceof w.HTMLMediaElement))return null;
    return {
      type:v instanceof w.HTMLVideoElement?'video':'audio',
      currentTime:Number.isFinite(v.currentTime)?Math.round(v.currentTime*1000)/1000:null,
      duration:Number.isFinite(v.duration)?Math.round(v.duration*1000)/1000:null,
      paused:!!v.paused,ended:!!v.ended,seeking:!!v.seeking,
      readyState:v.readyState,networkState:v.networkState,error:v.error?String(v.error.code||'media-error'):null
    };
  }

  function loginState(){
    try{
      const nodes=[...d.querySelectorAll(LOGIN)];
      let visibleCount=0;
      for(const el of nodes){
        if(!el.isConnected||!el.getClientRects().length)continue;
        const s=w.getComputedStyle(el);
        if(s.display!=='none'&&s.visibility!=='hidden'&&s.visibility!=='collapse'&&s.opacity!=='0')visibleCount++;
      }
      return {count:nodes.length,visibleCount};
    }catch(_){return {count:null,visibleCount:null};}
  }

  function createDiagnostics(session){
    const bootAt=now(),bootWallAt=Date.now();
    const events=[],cleanups=[],mediaBindings=new Map();
    let observer=null,expiryTimer=null,playerTimer=null;
    let lastProgressAt=-Infinity,stopped=false,playerRecord=null;
    const mediaProto=w.HTMLMediaElement&&w.HTMLMediaElement.prototype;
    const rawPrototypePause=mediaProto&&mediaProto.pause;
    let patchedPrototypePause=null;
    const PROGRESS_LOG_MS=15000;
    const DIAG_PROMPT=LOGIN+', .passport-login-tip-container, .login-tip, .bpx-player-toast-confirm-login';

    function push(type,data={}){
      if(stopped)return;
      events.push({t:Math.round((now()-bootAt)*10)/10,type,...data});
      if(events.length>MAX_DIAG_EVENTS)events.shift();
    }

    function promptState(){
      try{
        const nodes=[...d.querySelectorAll(DIAG_PROMPT)];
        let visibleCount=0;
        for(const el of nodes){
          if(!el.isConnected||!el.getClientRects().length)continue;
          const s=w.getComputedStyle(el);
          if(s.display!=='none'&&s.visibility!=='hidden'&&s.visibility!=='collapse'&&s.opacity!=='0')visibleCount++;
        }
        return {count:nodes.length,visibleCount};
      }catch(_){return {count:null,visibleCount:null};}
    }

    function playerState(){
      const p=w.player;
      if(!p||typeof p!=='object')return {present:false};
      const out={present:true,pauseType:typeof p.pause,mediaElementType:typeof p.mediaElement};
      try{
        if(typeof p.getMediaInfo==='function'){
          const info=p.getMediaInfo();
          const absolutePlayTime=Number(info&&info.absolutePlayTime);
          const relativePlayTime=Number(info&&info.relativePlayTime);
          if(Number.isFinite(absolutePlayTime))out.absolutePlayTime=Math.round(absolutePlayTime*1000)/1000;
          if(Number.isFinite(relativePlayTime))out.relativePlayTime=Math.round(relativePlayTime*1000)/1000;
        }
      }catch(_){out.mediaInfoError=true;}
      return out;
    }

    function observe(type,target,extra={}){
      push(type,{media:mediaState(target),player:playerState(),login:loginState(),prompt:promptState(),...extra});
    }

    if(rawPrototypePause){
      patchedPrototypePause=function(){
        observe('prototype-pause-call',this,{stack:sanitizeStack(new Error('prototype-pause-call').stack)});
        return rawPrototypePause.apply(this,arguments);
      };
      try{mediaProto.pause=patchedPrototypePause;}catch(_){patchedPrototypePause=null;}
    }

    function bindMedia(media){
      if(!(media instanceof w.HTMLMediaElement))return;
      const existing=mediaBindings.get(media);
      if(existing&&media.pause===existing.wrapper)return;
      const original=media.pause;
      if(typeof original!=='function')return;
      const ownBefore=Object.prototype.hasOwnProperty.call(media,'pause');
      const wrapper=function(){
        observe('media-instance-pause-call',media,{
          ownPauseBefore:ownBefore,
          stack:sanitizeStack(new Error('media-instance-pause-call').stack)
        });
        return original.apply(this,arguments);
      };
      try{
        media.pause=wrapper;
        if(media.pause===wrapper){
          mediaBindings.set(media,{wrapper,original,ownBefore});
          observe('media-instance-bound',media,{ownPauseBefore:ownBefore});
        }
      }catch(_){}
    }

    function restoreMediaBindings(){
      for(const [media,record] of mediaBindings){
        if(media.pause!==record.wrapper)continue;
        try{
          if(record.ownBefore)media.pause=record.original;
          else delete media.pause;
        }catch(_){}
      }
      mediaBindings.clear();
    }

    function hookPlayer(){
      if(stopped)return;
      const p=w.player;
      if(p&&typeof p==='object'){
        if(typeof p.pause==='function'&&(!playerRecord||playerRecord.player!==p||p.pause!==playerRecord.wrapper)){
          const original=p.pause;
          const wrapper=function(){
            push('player-pause-call',{
              player:playerState(),
              stack:sanitizeStack(new Error('player-pause-call').stack)
            });
            return original.apply(this,arguments);
          };
          try{
            p.pause=wrapper;
            if(p.pause===wrapper){
              playerRecord={player:p,wrapper,original};
              push('player-pause-bound',{player:playerState()});
            }
          }catch(_){}
        }
        try{
          if(typeof p.mediaElement==='function')bindMedia(p.mediaElement());
        }catch(_){}
      }
      try{
        for(const media of d.querySelectorAll('video,audio'))bindMedia(media);
      }catch(_){}
      playerTimer=w.setTimeout(hookPlayer,250);
    }
    hookPlayer();

    function onMedia(event){
      bindMedia(event.target);
      if(event.type==='timeupdate'){
        if(now()-lastProgressAt<PROGRESS_LOG_MS)return;
        lastProgressAt=now();
      }
      observe('media-'+event.type,event.target);
    }
    for(const type of ['playing','pause','waiting','seeking','seeked','ended','error','stalled','emptied','loadstart','timeupdate']){
      d.addEventListener(type,onMedia,true);
      cleanups.push(()=>d.removeEventListener(type,onMedia,true));
    }

    function onInput(event){
      if(event.isTrusted)push('user-input',{event:event.type});
    }
    for(const type of ['pointerdown','click','keydown','touchstart']){
      d.addEventListener(type,onInput,{capture:true,passive:true});
      cleanups.push(()=>d.removeEventListener(type,onInput,true));
    }

    function checkLoginNode(node,action){
      if(!(node instanceof w.Element))return;
      try{
        if(node.matches(DIAG_PROMPT)||node.querySelector(DIAG_PROMPT))push('login-layer-'+action,{login:loginState(),prompt:promptState()});
      }catch(_){}
    }
    function startObserver(){
      if(observer||!d.documentElement||!w.MutationObserver)return;
      observer=new w.MutationObserver(mutations=>{
        for(const m of mutations){
          if(m.type==='attributes')checkLoginNode(m.target,'changed');
          for(const node of m.addedNodes||[])checkLoginNode(node,'added');
          for(const node of m.removedNodes||[])checkLoginNode(node,'removed');
        }
      });
      observer.observe(d.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','aria-hidden']});
    }
    startObserver();
    if(!observer){
      const onReady=()=>startObserver();
      d.addEventListener('readystatechange',onReady,true);
      cleanups.push(()=>d.removeEventListener('readystatechange',onReady,true));
    }

    push('diagnostic-active',{atDocumentStart:d.readyState==='loading'});
    expiryTimer=w.setTimeout(()=>{
      clearDiagSession();
      stop();
      log('diagnostic-expired');
    },Math.max(0,DIAG_TTL_MS-(Date.now()-session.startedAt)));

    function report(){
      return JSON.stringify({
        schema:2,
        helperVersion:VERSION,
        site:'bilibili',
        route:routeInfo(),
        diagnostic:{
          startedAt:new Date(session.startedAt).toISOString(),
          bootDelayMs:Math.max(0,Math.round(bootWallAt-session.startedAt)),
          generatedAt:new Date().toISOString(),
          eventCount:events.length
        },
        current:{player:playerState(),login:loginState(),prompt:promptState()},
        events:events.slice()
      },null,2);
    }

    function stop(){
      if(stopped)return;
      stopped=true;
      if(observer)observer.disconnect();
      observer=null;
      if(expiryTimer!==null)w.clearTimeout(expiryTimer);
      expiryTimer=null;
      if(playerTimer!==null)w.clearTimeout(playerTimer);
      playerTimer=null;
      for(const fn of cleanups.splice(0))try{fn();}catch(_){}
      if(playerRecord&&playerRecord.player.pause===playerRecord.wrapper){
        try{playerRecord.player.pause=playerRecord.original;}catch(_){}
      }
      playerRecord=null;
      restoreMediaBindings();
      if(patchedPrototypePause&&mediaProto&&mediaProto.pause===patchedPrototypePause){
        try{mediaProto.pause=rawPrototypePause;}catch(_){}
      }
    }

    return {report,stop};
  }

  const diagSession=readDiagSession();
  const diagnostics=diagSession?createDiagnostics(diagSession):null;

  function registerMenu(){
    if(typeof GM_registerMenuCommand!=='function')return;
    if(!diagnostics){
      GM_registerMenuCommand('AdGuard Helper: 1회 진단 시작',beginDiagSession);
      return;
    }
    GM_registerMenuCommand('AdGuard Helper: 진단 결과 복사·종료',()=>{
      const text=diagnostics.report();
      try{
        GM_setClipboard(text,'text',()=>{
          clearDiagSession();
          diagnostics.stop();
          log('diagnostic-copied-and-stopped');
        });
      }catch(_){
        w.console.info('[AdGuard Helper] diagnostic report',text);
        log('diagnostic-copy-failed-see-console');
      }
    });
    GM_registerMenuCommand('AdGuard Helper: 진단 취소',()=>{
      clearDiagSession();
      diagnostics.stop();
      log('diagnostic-cancelled');
    });
  }
  registerMenu();

  // Site module: Bilibili. No global media, timer, network, or authentication blocking.
  const identity=v=>w.location.pathname+'|'+w.location.search+'|'+(v.currentSrc||v.src);
  const isVideo=v=>v instanceof w.HTMLVideoElement&&v.isConnected&&!!v.closest(PLAYER);
  const visible=el=>{
    if(!el.isConnected||!el.getClientRects().length)return false;
    const s=w.getComputedStyle(el);
    return s.display!=='none'&&s.visibility!=='hidden'&&s.visibility!=='collapse'&&s.opacity!=='0';
  };
  const loginNodes=()=>[...d.querySelectorAll(LOGIN)].filter(el=>!el.parentElement?.closest(LOGIN)&&!el.closest('.bili-header, #bili-header-container'));
  let active=null,pending=null,timer=null,lastInput=-Infinity;
  function cancel(){
    if(timer!==null)w.clearTimeout(timer);
    timer=null;pending=null;
  }
  function reset(){cancel();active=null;}
  const same=s=>inScope()&&active===s&&isVideo(s.video)&&identity(s.video)===s.identity;
  function baseline(s){
    s.nodes=new Map(loginNodes().map(el=>[el,visible(el)]));s.evidence=null;
  }
  function scan(s){
    const next=new Map();
    for(const el of loginNodes()){
      const shown=visible(el);next.set(el,shown);
      if(!s.nodes.has(el)||(shown&&!s.nodes.get(el)))s.evidence={el,time:now()};
    }
    s.nodes=next;s.scanned=now();
  }
  function observePlayback(v){
    if(!inScope()){reset();return;}
    if(!isVideo(v)||v.paused||v.ended||v.seeking||v.error)return;
    if(!active||active.video!==v||!same(active)){
      reset();
      active={video:v,identity:identity(v),playing:true,progress:false,start:v.currentTime,nodes:new Map(),evidence:null,scanned:now(),lastAttempt:-Infinity};
      baseline(active);log('tracking-video');
    }
    const s=active;
    if(pending)cancel();
    s.playing=true;
    if(Math.abs(v.currentTime-s.start)>=0.2)s.progress=true;
    if(now()-s.scanned>=250)scan(s);
  }
  function eligible(s){
    const v=s.video;
    return same(s)&&!d.hidden&&v.paused&&!v.ended&&!v.seeking&&!v.error&&
      v.readyState>=2&&Number.isFinite(v.duration)&&v.duration-v.currentTime>0.75&&now()-lastInput>=INPUT_MS;
  }
  function resume(p){
    if(pending!==p)return;
    const s=p.state;
    if(!eligible(s)){cancel();return;}
    cancel();
    try{
      Promise.resolve(s.video.play()).then(
        ()=>{if(same(s))log('recovery-play-resolved');},
        ()=>{if(same(s))log('recovery-play-rejected');}
      );
    }catch(_){log('recovery-play-rejected');}
  }
  function inspect(p){
    if(pending!==p)return;
    const s=p.state;
    if(!eligible(s)){cancel();return;}
    scan(s);
    const e=s.evidence;
    if(e&&Math.abs(e.time-p.at)<=WINDOW_MS&&e.time>=lastInput){
      s.evidence=null;s.lastAttempt=now();
      log('login-prompt-correlated');
      const el=e.el,close=el.isConnected?el.querySelector(CLOSE):null;
      if(close){
        try{close.click();}catch(_){log('prompt-close-failed');cancel();return;}
      }else if(el.isConnected&&visible(el)){
        log('prompt-close-not-found');cancel();return;
      }
      if(pending===p)timer=w.setTimeout(()=>resume(p),100);
      return;
    }
    if(now()-p.at>=WINDOW_MS){log('pause-unclassified-no-recovery');cancel();return;}
    timer=w.setTimeout(()=>inspect(p),150);
  }
  function onPause(event){
    const s=active;
    if(!s||s.video!==event.target||!same(s)||!s.playing)return;
    s.playing=false;
    if(!s.progress||!eligible(s)||now()-s.lastAttempt<COOLDOWN_MS){log('pause-preserved');return;}
    cancel();pending={state:s,at:now()};inspect(pending);
  }
  function onInput(event){
    if(!event.isTrusted)return;
    lastInput=now();cancel();
    if(active)baseline(active);
  }
  function onDisruption(event){
    if(active?.video!==event.target)return;
    cancel();
    if(['ended','emptied','error','loadstart'].includes(event.type))active=null;
    else{active.playing=false;active.progress=false;active.start=event.target.currentTime;baseline(active);}
  }
  for(const t of ['playing','timeupdate'])d.addEventListener(t,e=>observePlayback(e.target),true);
  d.addEventListener('pause',onPause,true);
  for(const t of ['seeking','waiting','ended','emptied','error','loadstart'])d.addEventListener(t,onDisruption,true);
  for(const t of ['pointerdown','click','keydown','touchstart'])d.addEventListener(t,onInput,{capture:true,passive:true});
  d.addEventListener('visibilitychange',()=>{if(d.hidden)cancel();});
  w.addEventListener('popstate',reset);
  w.addEventListener('pagehide',reset);
  log('v0.2.1 active (trial)');
})(window, document);
