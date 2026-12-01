'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'adguard-helper.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(__dirname, 'adguard-helper.meta.js'), 'utf8');
assert.equal(source.slice(0, source.indexOf('// ==/UserScript==') + '// ==/UserScript=='.length).trim(), meta.trim());
const program = new vm.Script(source);
const runTests = function runTests(start) {
  const results=[];
  function fixture(){
    let time=0,seq=0;
    const timers=new Map(),events=new Map(),winEvents=new Map(),nodes=[],logs=[];
    const dispatch=(map,type,event)=>{for(const fn of map.get(type)||[])fn({type,...event});};
    const add=(map,type,fn)=>map.set(type,[...(map.get(type)||[]),fn]);
    class Video{
      constructor(){Object.assign(this,{isConnected:true,paused:false,ended:false,seeking:false,error:null,readyState:4,duration:300,currentTime:0,currentSrc:'local:test',plays:0});}
      closest(){return this.inPlayer===false?null:{};}
      play(){this.plays++;if(this.reject)return Promise.reject(Error('mock'));this.paused=false;return Promise.resolve();}
    }
    const d={hidden:false,querySelectorAll:()=>nodes.filter(n=>n.isConnected),addEventListener:(type,fn)=>add(events,type,fn)};
    const w={location:{origin:'https://www.bilibili.com',pathname:'/video/BVtest',search:''},performance:{now:()=>time},console:{info:(...a)=>logs.push(a.join(' '))},HTMLVideoElement:Video,getComputedStyle:el=>({display:el.shown?'block':'none',visibility:'visible',opacity:'1'}),setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,at:time+ms});return id;},clearTimeout:id=>timers.delete(id),addEventListener:(type,fn)=>add(winEvents,type,fn)};w.top=w;
    const advance=ms=>{const end=time+ms;for(;;){const next=[...timers.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;const [id,t]=next;timers.delete(id);time=t.at;t.fn();}time=end;};
    const fire=(type,target,extra={})=>dispatch(events,type,{target,...extra});
    const v=new Video();
    const begin=(video=v)=>{fire('playing',video);advance(3000);video.currentTime=10;fire('timeupdate',video);};
    const pause=(video=v)=>{video.paused=true;fire('pause',video);};
    const prompt=(shown=true,closeable=true)=>{const el={isConnected:true,shown,closed:0,parentElement:null,closest:()=>null,getClientRects(){return this.shown?[{}]:[];},querySelector:()=>closeable?{click(){el.closed++;el.isConnected=false;}}:null};nodes.push(el);return el;};
    return {w,d,v,logs,nodes,advance,fire,begin,pause,prompt,Video,events,timers,start:()=>start(w,d)};
  }
  const assert=(x,msg)=>{if(!x)throw Error(msg);};
  const test=(name,fn)=>{const f=fixture();f.start();fn(f);results.push(name);};
  test('fresh login modal -> one recovery',f=>{f.begin();const p=f.prompt();f.pause();f.advance(500);assert(p.closed===1&&f.v.plays===1,'not recovered');});
  test('login modal arrives after pause',f=>{f.begin();f.pause();f.advance(300);f.prompt();f.advance(500);assert(f.v.plays===1,'late prompt');});
  test('ad-blocked hidden modal -> recovery',f=>{f.begin();f.prompt(false,false);f.pause();f.advance(500);assert(f.v.plays===1,'hidden prompt');});
  test('existing login modal -> no recovery',f=>{f.prompt();f.begin();f.pause();f.advance(3000);assert(f.v.plays===0,'old prompt');});
  test('existing hidden modal becomes visible -> recovery',f=>{const p=f.prompt(false);f.begin();p.shown=true;f.pause();f.advance(500);assert(f.v.plays===1,'shown prompt');});
  test('no login evidence -> no recovery',f=>{f.begin();f.pause();f.advance(3000);assert(f.v.plays===0&&f.timers.size===0,'unclassified pause');});
  test('manual input + prompt -> preserve pause',f=>{f.begin();f.fire('pointerdown',{}, {isTrusted:true});f.prompt();f.pause();f.advance(3000);assert(f.v.plays===0,'manual pause');});
  test('manual input during pending recovery -> cancel',f=>{f.begin();f.prompt();f.pause();f.fire('keydown',{}, {isTrusted:true});f.advance(500);assert(f.v.plays===0&&f.timers.size===0,'late input');});
  test('ended video -> preserve',f=>{f.begin();f.v.ended=true;f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'ended');});
  test('near end -> preserve',f=>{f.begin();f.v.currentTime=299.7;f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'near end');});
  test('seek -> no recovery',f=>{f.begin();f.v.seeking=true;f.fire('seeking',f.v);f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'seek');});
  test('buffering -> no recovery',f=>{f.begin();f.fire('waiting',f.v);f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'waiting');});
  test('route change -> cancel',f=>{f.begin();f.prompt();f.pause();f.w.location.pathname='/video/BVnext';f.advance(500);assert(f.v.plays===0,'route');});
  test('new media -> cancel previous recovery',f=>{f.begin();f.prompt();f.pause();const v2=new f.Video();v2.currentSrc='local:new';f.fire('playing',v2);f.advance(500);assert(f.v.plays===0&&v2.plays===0,'media change');});
  test('hidden document -> no recovery',f=>{f.begin();f.d.hidden=true;f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'hidden tab');});
  test('visible prompt without close control -> no recovery',f=>{f.begin();f.prompt(true,false);f.pause();f.advance(500);assert(f.v.plays===0,'unknown close control');});
  test('rejected play -> no repeated attempt',f=>{f.begin();f.v.reject=true;f.prompt();f.pause();f.advance(30000);assert(f.v.plays===1&&f.timers.size===0,'retry storm');});
  test('duplicate bootstrap -> single listeners',f=>{f.start();assert(f.events.get('pause').length===1,'duplicate');});
  test('out of scope -> no listeners',f=>{const o=fixture();o.w.location.pathname='/bangumi/play/ep1';o.start();assert(o.events.size===0,'out of scope');});
  test('no recovery before playback progression',f=>{f.fire('playing',f.v);f.prompt();f.pause();f.advance(500);assert(f.v.plays===0,'startup');});
  return results;
};
const results = runTests((window, document) => program.runInNewContext({window, document}));
console.log(results.map(s => 'PASS '+s).join('\n')); console.log(results.length+' mock tests passed');
