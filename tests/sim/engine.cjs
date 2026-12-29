// Execute the shipped sampler, race clock, input handling, AI and scorer.
// Only the scene, storage, sound and post-race rendering are stubbed.
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
function section(a,b){
  const x=src.indexOf(a),y=src.indexOf(b,x+a.length);
  if(x<0||y<0)throw Error('Missing game section '+a);
  return src.slice(x,y);
}
// Load the bundled Three.js CatmullRomCurve3 and the 50 live road definitions.
// Scenery factories are not needed to compute grades, length or curvature.
function buildTracks(){
  const create=new Function([
    section('var na="','// Each road and its scenery'),
    section('function tourStyle(','// Painted once').replace('build:tourCourse','build:null'),
    section('const courseStyles=[','function Hh(').replace(/build:\w+/g,'build:null'),
    section('var eo=[','var Zt='),
    'return eo.map((_,id)=>jh(id));'
  ].join('\n'));
  return create();
}
// Use a single JS realm, like the browser, for all physics ticks.
const game=new Function('courseStyles',[
"'use strict';",
section('var Me=(i,t,e)=>Math.max(t,Math.min(e,i)),bn=', 'function $h('),
'const '+section('carSpecs=[','// The front and rear corners'),
section('const driftTarget=',';'),';',
section('const chapterSize=','function stageStars('),
section('const upgradePrices=','function performanceBars('),
section('const slots=[','// A ranked start'),section('function stageStars(','function sumStars('),
section('function N0(dt){','function hu('),section('function w0(){','function bindTouch'),
section('function checkKnockout(){','// A ready slot'),
section('function L0(){','// The shield uses'),
section('function launchRace(','function cs('),
section('function recordFinish(rank){','  const day=localDay(race.at)'),
'result=race;}',
`
const Nl=String,noop=()=>{},Ne=noop,Xl=noop,Se=noop,ql=noop,Zl=noop,hs=noop,clearInput=noop,Gl=noop,nr=noop,resultKey=noop,showResult=noop,settleElimination=noop;
const Re={chase:noop,selectRivals:noop,trails:{clear:noop}};
const heldKeys=[],fingers=new Map(),oe={car:0,assist:true,bests:[]},gamepadHeld=new Set(),prizeCoins=[10,8,6,4];
let fe,Ie,ni,ue='career',Ii=0,so=false,result,stick=0;
function prepareStage(stage){
  Ie=courseStyles[stage.track];
  grid=careerGrid(stage,fe.car);
}
function run(id,policy,options={}){
 const stage=stages[id-1];
 result=null;
 oe.car=options.car??0;
 launchRace({upgrades:{[oe.car]:options.levels??[5,5,5]}},stage,null,false);
 while(Ii>0)N0(1/120);
 const drive=policy(stage,fe,Ie,ni,options);
 const delta=options.frames||2;
 for(let j=0;j<18000&&!fe.out&&!fe.done;j++){
  if(j%delta===0){
   const act=drive();
   const x=act.axis;
   stick=Math.sign(x)*Math.max(0,(Math.abs(x)-.19)/.81);
   gamepadHeld.clear();
   for(const k of ['gas','brake','hand','boost','left','right'])if(act[k])gamepadHeld.add(k);
  }
  N0(1/120);
 }
 return result||{stars:0,rank:4,out:fe.out,elapsed:fe.elapsed,hits:fe.hits,topSpeed:fe.topSpeed};
}
return {run,stages,carSpecs,stageStars,tunedCar,boostLimit,maxBoostKmh,tracks:courseStyles,
  create:Yh,tick:Zh,setupChallenge,passedRadar}
`].join('\n'));
module.exports=game(buildTracks());
