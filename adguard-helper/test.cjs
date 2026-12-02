'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'adguard-helper.user.js'),'utf8');
const meta=fs.readFileSync(path.join(__dirname,'adguard-helper.meta.js'),'utf8');
const headerEnd=source.indexOf('// ==/UserScript==')+'// ==/UserScript=='.length;
assert.equal(source.slice(0,headerEnd).trim(),meta.trim());
assert.match(meta,/\/video\/\*/);
assert.match(meta,/\/\*\/video\/\*/);
assert.match(meta,/@version\s+0\.2\.1/);
assert.match(meta,/@grant\s+GM_registerMenuCommand/);
assert.match(meta,/@grant\s+GM_setClipboard/);
new vm.Script(source);

function fixture(options={}){
  let time=0,seq=0,reloads=0,clipboard='';
  const timers=new Map(),events=new Map(),winEvents=new Map(),nodes=[],logs=[],menus=new Map(),store=new Map();
  const dispatch=(map,type,event)=>{for(const fn of map.get(type)||[])fn({type,...event});};
  const add=(map,type,fn)=>map.set(type,[...(map.get(type)||[]),fn]);
  const remove=(map,type,fn)=>map.set(type,(map.get(type)||[]).filter(x=>x!==fn));

  class Element{
    constructor(){this.isConnected=true;this.shown=true;this.parentElement=null;this.children=[];}
    getClientRects(){return this.shown?[{}]:[];}
    matches(){return false;}
    querySelector(){return null;}
    closest(){return null;}
  }
  class Media extends Element{
    constructor(){super();Object.assign(this,{paused:false,ended:false,seeking:false,error:null,readyState:4,networkState:1,duration:300,currentTime:0,currentSrc:'local:test',src:'',plays:0,pauses:0});}
    play(){this.plays++;if(this.reject)return Promise.reject(Error('mock'));this.paused=false;return Promise.resolve();}
    pause(){this.pauses++;this.paused=true;}
  }
  const nativePause=Media.prototype.pause;
  class Video extends Media{
    closest(){return this.inPlayer===false?null:{};}
  }
  class FakeMutationObserver{
    constructor(cb){this.cb=cb;this.active=false;fixture.lastObserver=this;}
    observe(){this.active=true;}
    disconnect(){this.active=false;}
  }

  const d={
    hidden:false,readyState:'loading',documentElement:new Element(),
    querySelectorAll:()=>nodes.filter(n=>n.isConnected),
    addEventListener:(type,fn)=>add(events,type,fn),
    removeEventListener:(type,fn)=>remove(events,type,fn)
  };
  const sessionStorage={
    getItem:key=>store.has(key)?store.get(key):null,
    setItem:(key,value)=>store.set(key,String(value)),
    removeItem:key=>store.delete(key)
  };
  if(options.diag)store.set('naegyein.adguard-helper.diag.v1',JSON.stringify({v:1,startedAt:Date.now()}));
  const w={
    location:{origin:'https://www.bilibili.com',pathname:options.pathname||'/video/BVtest',search:'',reload:()=>{reloads++;}},
    performance:{now:()=>time},console:{info:(...a)=>logs.push(a.join(' '))},
    HTMLMediaElement:Media,HTMLVideoElement:Video,Element,MutationObserver:FakeMutationObserver,
    sessionStorage,
    getComputedStyle:el=>({display:el.shown?'block':'none',visibility:'visible',opacity:'1'}),
    setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:time+ms});return id;},
    clearTimeout:id=>timers.delete(id),
    addEventListener:(type,fn)=>add(winEvents,type,fn),
    removeEventListener:(type,fn)=>remove(winEvents,type,fn)
  };
  w.top=w;
  const GM_registerMenuCommand=(name,cb)=>{menus.set(name,cb);return name;};
  const GM_setClipboard=(text,type,cb)=>{clipboard=String(text);if(cb)cb();};
  const context={window:w,document:d,GM_registerMenuCommand,GM_setClipboard,URL};
  const program=new vm.Script(source);
  const start=()=>program.runInNewContext(context);
  const advance=ms=>{const end=time+ms;for(;;){const next=[...timers.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [id,t]=next;timers.delete(id);time=t.at;t.fn();}time=end;};
  const fire=(type,target,extra={})=>dispatch(events,type,{target,...extra});
  const v=new Video();
  const begin=(video=v)=>{fire('playing',video);advance(3000);video.currentTime=10;fire('timeupdate',video);};
  const pause=(video=v)=>{video.paused=true;fire('pause',video);};
  const prompt=(shown=true,closeable=true)=>{
    const el=new Element();el.shown=shown;el.closed=0;
    el.matches=()=>true;
    el.querySelector=()=>closeable?{click(){el.closed++;el.isConnected=false;}}:null;
    nodes.push(el);return el;
  };
  return {w,d,v,logs,nodes,advance,fire,begin,pause,prompt,Video,Media,events,timers,menus,store,nativePause,start,get reloads(){return reloads;},get clipboard(){return clipboard;}};
}

const tests=[];
function test(name,fn){const f=fixture();f.start();fn(f);tests.push(name);}
function testWith(name,options,fn){const f=fixture(options);f.start();fn(f);tests.push(name);}

// v0.1.0 playback behavior regression coverage.
test('fresh login modal -> one recovery',f=>{f.begin();const p=f.prompt();f.pause();f.advance(500);assert.equal(p.closed,1);assert.equal(f.v.plays,1);});
test('login modal arrives after pause',f=>{f.begin();f.pause();f.advance(300);f.prompt();f.advance(500);assert.equal(f.v.plays,1);});
test('ad-blocked hidden modal -> recovery',f=>{f.begin();f.prompt(false,false);f.pause();f.advance(500);assert.equal(f.v.plays,1);});
test('existing login modal -> no recovery',f=>{f.prompt();f.begin();f.pause();f.advance(3000);assert.equal(f.v.plays,0);});
test('existing hidden modal becomes visible -> recovery',f=>{const p=f.prompt(false);f.begin();p.shown=true;f.pause();f.advance(500);assert.equal(f.v.plays,1);});
test('no login evidence -> no recovery',f=>{f.begin();f.pause();f.advance(3000);assert.equal(f.v.plays,0);assert.equal(f.timers.size,0);});
test('manual input + prompt -> preserve pause',f=>{f.begin();f.fire('pointerdown',{}, {isTrusted:true});f.prompt();f.pause();f.advance(3000);assert.equal(f.v.plays,0);});
test('manual input during pending recovery -> cancel',f=>{f.begin();f.prompt();f.pause();f.fire('keydown',{}, {isTrusted:true});f.advance(500);assert.equal(f.v.plays,0);assert.equal(f.timers.size,0);});
test('ended video -> preserve',f=>{f.begin();f.v.ended=true;f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('near end -> preserve',f=>{f.begin();f.v.currentTime=299.7;f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('seek -> no recovery',f=>{f.begin();f.v.seeking=true;f.fire('seeking',f.v);f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('buffering -> no recovery',f=>{f.begin();f.fire('waiting',f.v);f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('route change -> cancel',f=>{f.begin();f.prompt();f.pause();f.w.location.pathname='/video/BVnext';f.advance(500);assert.equal(f.v.plays,0);});
test('new media -> cancel previous recovery',f=>{f.begin();f.prompt();f.pause();const v2=new f.Video();v2.currentSrc='local:new';f.fire('playing',v2);f.advance(500);assert.equal(f.v.plays,0);assert.equal(v2.plays,0);});
test('hidden document -> no recovery',f=>{f.begin();f.d.hidden=true;f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('visible prompt without close control -> no recovery',f=>{f.begin();f.prompt(true,false);f.pause();f.advance(500);assert.equal(f.v.plays,0);});
test('rejected play -> no repeated attempt',f=>{f.begin();f.v.reject=true;f.prompt();f.pause();f.advance(30000);assert.equal(f.v.plays,1);assert.equal(f.timers.size,0);});
test('duplicate bootstrap -> single listeners',f=>{f.start();assert.equal(f.events.get('pause').length,1);});
testWith('out of scope -> no listeners',{pathname:'/bangumi/play/ep1'},f=>{assert.equal(f.events.size,0);assert.equal(f.menus.size,0);});
test('no recovery before playback progression',f=>{f.fire('playing',f.v);f.prompt();f.pause();f.advance(500);assert.equal(f.v.plays,0);});

// v0.2.1 route and on-demand diagnostics.
testWith('localized video route is supported',{pathname:'/zh-Hans/video/BVtest/'},f=>{assert.ok(f.events.get('pause')?.length);assert.ok(f.menus.has('AdGuard Helper: 1회 진단 시작'));});
test('diagnostics are inert by default',f=>{assert.equal(f.Media.prototype.pause,f.nativePause);assert.deepEqual([...f.menus.keys()],['AdGuard Helper: 1회 진단 시작']);});
test('start diagnostic stores one-tab flag and reloads',f=>{f.menus.get('AdGuard Helper: 1회 진단 시작')();assert.ok(f.store.has('naegyein.adguard-helper.diag.v1'));assert.equal(f.reloads,1);});
testWith('active diagnostic records pause stack and copies report',{diag:true,pathname:'/zh-Hans/video/BVsecret/?token=secret'},f=>{
  assert.notEqual(f.Media.prototype.pause,f.nativePause);
  f.v.currentTime=62.5;f.v.pause();f.fire('pause',f.v);
  f.menus.get('AdGuard Helper: 진단 결과 복사·종료')();
  const report=JSON.parse(f.clipboard);
  assert.equal(report.helperVersion,'0.2.1');
  assert.equal(report.schema,2);
  assert.equal(report.route.locale,'zh-Hans');
  assert.ok(report.events.some(e=>e.type==='prototype-pause-call'&&e.stack));
  assert.ok(report.events.some(e=>e.type==='media-pause'));
  assert.ok(!f.clipboard.includes('BVsecret'));
  assert.ok(!f.clipboard.includes('token=secret'));
  assert.equal(f.store.has('naegyein.adguard-helper.diag.v1'),false);
  assert.equal(f.Media.prototype.pause,f.nativePause);
});
testWith('diagnostic captures player and media instance pause paths',{diag:true},f=>{
  f.w.player={
    mediaElement:()=>f.v,
    getMediaInfo:()=>({absolutePlayTime:60,relativePlayTime:10,playUrl:'secret-token'}),
    pause(){f.v.pause();}
  };
  f.advance(250);
  f.w.player.pause();
  f.fire('pause',f.v);
  f.menus.get('AdGuard Helper: 진단 결과 복사·종료')();
  const report=JSON.parse(f.clipboard),types=report.events.map(e=>e.type);
  assert.ok(types.includes('player-pause-call'));
  assert.ok(types.includes('media-instance-pause-call'));
  assert.ok(types.includes('prototype-pause-call'));
  assert.equal(report.current.player.absolutePlayTime,60);
  assert.ok(!f.clipboard.includes('secret-token'));
});
testWith('diagnostic cancel restores native pause',{diag:true},f=>{assert.notEqual(f.Media.prototype.pause,f.nativePause);f.menus.get('AdGuard Helper: 진단 취소')();assert.equal(f.Media.prototype.pause,f.nativePause);assert.equal(f.store.size,0);});

console.log(tests.map(x=>'PASS '+x).join('\n'));
console.log(tests.length+' tests passed');
