// Run with node --test tests/career.test.mjs. The game ships as one self-contained HTML file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function section(from,to){
  const a=html.indexOf(from),b=html.indexOf(to,a);
  assert.ok(a!==-1&&b>a,from);
  return html.slice(a,b);
}

const {stages,readCareer,currentStage,stageOpen,stageStars,settleStage,stageCost,canEase,updateChallenge}=
  runInNewContext(section('const chapterSize=','function readWallet()')+
    '\n({stages,readCareer,currentStage,stageOpen,stageStars,settleStage,stageCost,canEase,updateChallenge})',
    {raceCost:5,driftTarget:3,Me:(n,min,max)=>Math.min(max,Math.max(min,n))});

function perfectRace(stage,car){
  return {car,rank:1,elapsed:1,hits:0,points:1000,drifts:20,apex:3,splits:3,
    maxChain:500,passes:3,streak:3,topSpeed:282,zoneSpeed:282,heldSeconds:1,boosts:stage.goals.some(g=>g.max)?0:10};
}

test('six uninterrupted chapters, original duels, two elite races each and all 50 circuits',()=>{
  assert.equal(stages.length,180);
  assert.equal(new Set(stages.map(t=>t.track)).size,50);
  assert.deepEqual(Array.from(stages.filter(t=>t.boss),t=>t.track),[1,13,4,11,19,22]);
  for(const [i,t] of stages.entries()){
    assert.equal(t.id,i+1);
    assert.equal(t.chapter,Math.floor(i/30));
    assert.equal(!!t.boss,i%30===29);
    assert.equal(t.elite,[9,19].includes(i%30));
    assert.ok(t.track>=0&&t.track<50&&t.pace>0);
    assert.equal(t.goals.length,3);
    const ideal=perfectRace(t,8);
    assert.equal(stageStars(t,ideal),3,t.name);
    assert.equal(stageStars(t,{...ideal,easy:true}),1);
    assert.equal(stageStars(t,{...ideal,out:1}),0);
  }
});

test('a common measured speed challenge binds only the third star, regardless of car ID',()=>{
  for(const stage of stages){
    if(stage.id<=140){assert.equal(stage.radar,undefined);continue}
    const {kmh,hold,mode}=stage.radar;
    assert.equal(kmh,[245,250,256,261,266,272,277,277][Math.floor((stage.id-141)/5)]);
    for(const car of [0,2,8,undefined]){
      const race=perfectRace(stage,car);
      const key=mode==='lap'?'topSpeed':'zoneSpeed';
      assert.equal(stageStars(stage,{...race,[key]:kmh}),3);
      assert.equal(stageStars(stage,{...race,[key]:kmh-1}),2);
      const neededForEarlierStar=stage.goals.slice(0,2).findIndex(g=>g.key===key);
      assert.equal(stageStars(stage,{...race,[key]:undefined}),neededForEarlierStar<0?2:neededForEarlierStar);
      if(hold){
        assert.equal(stageStars(stage,{...race,heldSeconds:hold-.001}),2);
        assert.equal(stageStars(stage,{...race,heldSeconds:hold}),3);
      }
    }
  }
  const last=stages.at(-1),race=perfectRace(last,0);
  assert.equal(stageStars(last,{...race,hits:3}),1);
  assert.equal(stageStars(last,{...race,rank:2}),0);
  assert.equal(stageStars(last,{...race,easy:true}),1);
  assert.equal(stageStars(last,{...race,out:1}),0);
});

test('a two-star finish opens the next race, a new car can earn the difference once, old stars and chests stay',()=>{
  const stage=stages[140];
  const progress=readCareer({version:2,stars:Array(140).fill(3)});
  function finish(car,p){
    const race=perfectRace(stage,car);
    race.topSpeed=car===0?242:247;
    race.stars=stageStars(stage,race);
    settleStage({stage,car,cost:stageCost(stage,p)},race,p);
    return [race.stars,race.bonus,p.stars[140]];
  }
  assert.deepEqual(finish(0,progress),[2,25,2]);
  assert.equal(currentStage(progress).id,142);
  assert.equal(stageCost(stage,progress),2);
  assert.deepEqual(finish(2,progress),[3,25,3]);
  assert.deepEqual(finish(2,progress),[3,0,3]);
  const old=readCareer({version:2,stars:Array(180).fill(3),chests:Array(6).fill(7)});
  assert.deepEqual(finish(0,old),[2,0,3]);
  const saved=readCareer(JSON.parse(JSON.stringify(old)));
  assert.ok(saved.stars.every(n=>n===3));
  assert.ok(saved.chests.every(n=>n===7));
});

test('60-slot saves keep inherited chests, wins and gaps after a second read',()=>{
  const p=readCareer(readCareer({stars:Array(60).fill(3),chests:Array(6).fill(7)}));
  assert.equal(currentStage(p).id,10);
  assert.equal(p.stars.reduce((a,b)=>a+b),180);
  assert.ok(p.chests.every(mask=>mask===7));
  assert.ok(stageOpen(stages[29],p));
  assert.ok(!stageOpen(stages[10],p));
});

test('retries are stage-bound, run out, survive reload and clear on success',()=>{
  for(const [id,free] of [[1,1],[10,2],[30,3]]){
    const stage=stages[id-1];
    let p=readCareer({version:2,stars:Array(id-1).fill(3)});
    for(let attempt=0;attempt<5;attempt++){
      const cost=stageCost(stage,p);
      assert.equal(cost,attempt%(free+1)===0?5:0);
      if(!cost)p.retry.free--;
      settleStage({stage,cost},{stars:0},p);
      p=readCareer(p);
      assert.equal(canEase(stage,p),attempt===4);
      assert.equal(stageCost(stages[id],p),5);
    }
    const race={stars:1};
    settleStage({stage,cost:stageCost(stage,p)},race,p);
    assert.equal(race.bonus,10);
    assert.equal(p.retry,undefined);
    assert.equal(stageCost(stage,p),2);
    assert.equal(currentStage(p).id,id+1);
    for(const [stars,bonus] of [[3,40],[1,0],[0,0]]){
      const replay={stars};
      settleStage({stage,cost:2},replay,p);
      assert.equal(replay.bonus,bonus);
      assert.equal(p.stars[id-1],3);
      assert.equal(p.retry,undefined);
    }
  }
});

test('passes require clearance, a repass cannot score twice and each drift zone counts once',()=>{
  const d={s:0,run:0,passes:0,streak:0,checked:0,corners:[{center:40,meters:0}],apex:0};
  const field=[{s:3,ahead:true},{s:18,ahead:true}];
  const tick=(s,slide=0)=>{d.s=s;updateChallenge(d,{length:1000},field,slide,false)};
  tick(5);assert.equal(d.passes,0);
  tick(8);tick(-2);tick(10);tick(23,2);
  assert.equal(d.passes,2);assert.equal(d.streak,1);assert.equal(d.apex,0);
  tick(35,1);tick(40,5);assert.equal(d.apex,1);
});

test('the final duel requires victory, then at most two wall hits, then a clean timed win',()=>{
  const duel=stages[179];
  for(const [rank,hits,elapsed,stars] of [[2,0,79,0],[1,3,79,1],[1,2,79,2],[1,0,80.01,2],[1,0,80,3]]){
    assert.equal(stageStars(duel,{car:8,rank,hits,elapsed,zoneSpeed:277}),stars);
  }
  assert.equal(stageStars(duel,{rank:2,easy:true}),0);
});

// Run the shipped race setup without constructing a WebGL scene or a HUD.
function garageSession(){
  const noop=()=>{};
  const track={id:-1,length:900,sample:()=>({k:0})};
  const session={
    oe:{car:0},ue:'career',garageCourse:null,Ie:track,jh:id=>({...track,id}),
    Re:{c:track,load(t){this.c=t},selectCar(id){this.car=id},selectRivals:noop,trails:{clear:noop},chase:noop},
    clearStrip:noop,drawStrip:noop,clearInput:noop,paintFor:noop,R0:noop,Xl:noop,Se:noop,Ne:noop,Nl:String,hs:noop,ql:noop,Zl:noop
  };
  const code=[
    'const '+section('carSpecs=[','// The front and rear corners'),
    section('const upgradePrices=','function performanceBars('),
    section('function Yh()','function Pl('),section('function Jh(','function $h('),
    section('const slots=','// A ranked start'),section('function careerGrid(','function planRival('),
    section('function hasGoal(','\n'),section('function prepareStage(','function starIcons('),
    section('function stageSpeedHint(','function stageRule('),section('function launchRace(','function cs('),
    '({carSpecs,launchRace,stageSpeedHint})'
  ].join('\n');
  return Object.assign(session,runInNewContext(code,session));
}

test('all 180 starts use the garage model and its own upgrades, including one-make races and duels',()=>{
  const s=garageSession();
  const upgrades={0:[0,0,0],2:[5,3,4],8:[2,4,1]};
  assert.deepEqual(Array.from(stages.filter(t=>t.sameModel),t=>t.id),[130,140,144,146,148]);
  for(const stage of stages){
    assert.ok(!('car' in stage)&&!('stock' in stage));
    for(const [car,base] of s.carSpecs.entries()){
      s.oe.car=car;
      s.launchRace({upgrades},stage);
      assert.equal(s.fe.car,car);
      assert.equal(s.Re.car,car);
      assert.equal(s.Ie.id,stage.track);
      const [speed,accel,handling]=upgrades[car]??[0,0,0];
      for(const [key,level] of Object.entries({speed,accel,grip:handling,response:handling})){
        assert.equal(s.fe.spec[key],base[key]*(1+level*2/100),stage.id+' '+car+' '+key);
      }
      if(stage.sameModel)assert.ok(s.ni.every(r=>r.car===car));
      if(stage.boss)assert.deepEqual(Array.from(s.ni,r=>r.car),[stage.boss.car]);
    }
  }
});

test('speed advice accounts for boost and upgrades without changing star targets',()=>{
  const {stageSpeedHint}=garageSession(),stage=stages[129];
  const hint=(car,level)=>stageSpeedHint(stage,car,{upgrades:{[car]:[level,0,0]}});
  assert.match(hint(0,0),/3 星.*Lv\.1/);
  assert.equal(hint(0,1),'');
  assert.equal(hint(2,0),'');
  assert.match(stageSpeedHint(stages[140],2,{upgrades:{2:[4,0,0]}}),/3 星.*Lv\.5/);
  assert.match(stageSpeedHint(stages[140],0,{upgrades:{0:[5,5,5]}}),/差 3 km\/h.*换车/);
  assert.match(stageSpeedHint(stages[179],0,{upgrades:{0:[5,5,5]}}),/差 35 km\/h.*换车/);
  assert.equal(stageSpeedHint(stages[179],8,{upgrades:{8:[5,0,0]}}),'');
  assert.equal(hint(2,5),'');
  assert.equal(hint(8,0),'');
  assert.deepEqual(Array.from(stage.goals,g=>g.target),[223,1,225]);
});
