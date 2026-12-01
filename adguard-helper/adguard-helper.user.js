// ==UserScript==
// @name         AdGuard Helper
// @namespace    https://github.com/NAEGYEIN/N-Scripts/adguard-helper
// @version      0.1.0
// @description  Unofficial companion for public Bilibili video playback interrupted by automatic login prompts.
// @description:ko AdGuard 비공식 보완: 비리비리 일반 공개 영상의 자동 로그인 안내로 인한 재생 중단 복구.
// @match        https://www.bilibili.com/video/*
// @run-at       document-start
// @grant        none
// @noframes
// @homepageURL  https://github.com/NAEGYEIN/N-Scripts/tree/main/adguard-helper
// @supportURL   https://github.com/NAEGYEIN/N-Scripts/issues
// @updateURL    https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.meta.js
// @downloadURL  https://raw.githubusercontent.com/NAEGYEIN/N-Scripts/main/adguard-helper/adguard-helper.user.js
// ==/UserScript==

(function boot(w,d) {
  'use strict';
  const key=Symbol.for('naegyein.adguard-helper.instance');
  const inScope=()=>w.location.origin==='https://www.bilibili.com'&&w.location.pathname.startsWith('/video/');
  if(w.top!==w||!inScope()||w[key])return;
  w[key]=true;
  // Site module: Bilibili. No global media, timer, or authentication hooks.
  const PLAYER='.bpx-player-container, #bilibili-player, #playerWrap';
  const LOGIN='.bili-mini-mask, .bili-mini-login-mask, .bili-login-v2-mask, .bili-mini-login, .bili-login-v2-container, .passport-login-pop';
  const CLOSE='.bili-mini-close-icon, .bili-login-close, .bili-mini-login-close, .bili-login-v2-close, .passport-login-close, button[aria-label="关闭"], button[aria-label="Close"]';
  const INPUT_MS=1800, WINDOW_MS=2000, COOLDOWN_MS=8000;
  const now=()=>w.performance.now();
  const log=message=>w.console.info('[AdGuard Helper] [Bilibili]',message);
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
    // Require a new login layer around a genuine playback interruption.
    // A new layer hidden by an ad blocker is also evidence.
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
  // Delegated media events support player replacement without persistent polling.
  for(const t of ['playing','timeupdate'])d.addEventListener(t,e=>observePlayback(e.target),true);
  d.addEventListener('pause',onPause,true);
  for(const t of ['seeking','waiting','ended','emptied','error','loadstart'])d.addEventListener(t,onDisruption,true);
  for(const t of ['pointerdown','click','keydown','touchstart'])d.addEventListener(t,onInput,{capture:true,passive:true});
  d.addEventListener('visibilitychange',()=>{if(d.hidden)cancel();});
  w.addEventListener('popstate',reset);
  w.addEventListener('pagehide',reset);
  log('v0.1.0 active (trial)');
})(window, document);
