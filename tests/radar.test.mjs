import test from 'node:test';
import assert from 'node:assert/strict';
import game from './sim/engine.cjs';
import pilot from './sim/pilot.cjs';

const {create,setupChallenge,tick,tracks,stages,tunedCar,passedRadar}=game;
const straight={length:1000,half:7,sample:()=>({grade:0,k:0})};
function racer(){
  return Object.assign(create(),{spec:tunedCar(8,{upgrades:{8:[5,5,5]}}),fuel:0,v:45});
}
function step(driver,boost=false){
  tick(driver,straight,{gas:true,steer:0,boost,assist:true},1/120);
}

test('each strip fits on the real track, is shared with rivals and is absent from easy races',()=>{
  assert.equal(tracks.length,50);
  for(const stage of stages){
    const track=tracks[stage.track];
    if(stage.radar){
      const {start,end}=stage.radar;
      assert.ok(start>0&&start<end&&end+85<track.length,stage.name);
    }
    for(const easy of [true,false]){
      const driver=racer(),rival=Object.assign(racer(),{car:0,i:0});
      setupChallenge(driver,track,stage,[rival],easy);
      assert.equal(driver.radar,easy?undefined:stage.radar);
      assert.equal(rival.radar,driver.radar);
    }
  }
});

test('crossing a strip refuels once, but only manual boost accelerates toward the target',()=>{
  const stage=stages[144],r=racer();
  setupChallenge(r,straight,stage,[],false);
  r.s=stage.radar.start;
  step(r);
  assert.equal(r.fuel,70);
  assert.equal(r.boosts,0);
  assert.equal(r.boost,false);
  assert.equal(passedRadar(stage.radar,r),false);
  step(r,true);
  assert.ok(r.fuel<70);
  for(let n=0;n<190;n++)step(r,true);
  assert.equal(r.boosts,1);
  assert.ok(r.zoneSpeed<=game.maxBoostKmh(8));
  assert.ok(passedRadar(stage.radar,r));
});

test('off-strip peaks and interrupted bursts cannot win a sustained-speed challenge',()=>{
  const stage=stages[144],r=racer();
  setupChallenge(r,straight,stage,[],false);
  r.s=stage.radar.start-40;
  r.v=75;
  step(r);
  assert.ok(r.topSpeed>stage.radar.kmh);
  assert.equal(r.zoneSpeed,0);
  r.s=stage.radar.start;
  for(let i=0;i<2;i++){
    r.v=75;
    for(let n=0;n<30;n++)step(r,true);
    r.v=50;
    step(r);
  }
  assert.ok(r.heldSeconds<stage.radar.hold);
  assert.ok(!passedRadar(stage.radar,r));
  r.s=stage.radar.end;
  r.v=75;
  for(let n=0;n<60;n++)step(r,true);
  assert.ok(!passedRadar(stage.radar,r));
});

test('same vehicle on stage 141 can earn the third star through real upgrades',()=>{
  const factory=game.run(141,pilot,{car:2,levels:[0,5,5]});
  const tuned=game.run(141,pilot,{car:2,levels:[5,5,5]});
  assert.equal(factory.stars,2);
  assert.equal(tuned.stars,3);
  assert.ok(factory.topSpeed<245&&tuned.topSpeed>=245);
});
