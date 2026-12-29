// node tests/sim/sweep.cjs [output.csv]
const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
const {availableParallelism}=require('node:os');
const fs=require('node:fs');
const assert=require('node:assert/strict');
// Independent acceptance fixture. These cut-offs are not loaded by the game or pilot.
const boundaries=[140,160,145,145,145,150,150,150,180,160,170,165,180,180,170,160,155,165,165,155,155];
function simulate(car,stage,game,pilot){
  const expected=stage.id<=boundaries[car]?3:2;
  const {run,carSpecs,stageStars,boostLimit,tunedCar}=game;
  const spec=tunedCar(car,{upgrades:{[car]:[5,5,5]}});
  const ceiling=boostLimit(spec.speed)*3.6;
  if(expected===2){
    // Even a perfect run with unlimited fuel cannot satisfy this common objective.
    assert.ok(ceiling<stage.radar.kmh,car+' @ '+stage.id);
  }
  let best,tries=0;
  const bursts=stage.goals.some(g=>g.key==='boosts'&&!g.max);
  search: for(const load of [20,19,18,21,17,22,16,23]){
    for(const style of bursts?[0,1,2,3]:[0]){
      for(const frames of [2,3]){
        const r=run(stage.id,pilot,{car,load,style,frames});
        tries++;
        assert.ok(r.stars<=expected);
        assert.ok(r.topSpeed<=Math.round(ceiling));
        if(stage.radar&&!r.out){
          assert.ok(r.zoneSpeed<=r.topSpeed&&r.topSpeed<=Math.floor(ceiling));
        }
        if(!best||r.stars>best.stars)best={...r,load,style,frames};
        if(r.stars===expected)break search;
      }
    }
  }
  if(best.stars!==expected)console.error('MISS',car,stage.id,JSON.stringify(best));
  if(best.stars){
    // Identical measurements score identically without any vehicle identifier.
    assert.equal(best.car,car);
    assert.equal(best.stage,stage.id);
    assert.equal(stageStars(stage,{...best,car:undefined}),best.stars);
    assert.equal(stageStars(stage,{...best,car:(car+1)%21}),best.stars);
  }
  const {stars,rank,hits,elapsed,topSpeed,zoneSpeed,heldSeconds,load,style,frames}=best;
  return {car,model:carSpecs[car].name,stage:stage.id,name:stage.name,expected,stars,rank,hits,
    seconds:elapsed.toFixed(4),maxKmh:Math.round(ceiling),topSpeed,mode:stage.radar?.mode,
    target:stage.radar?.kmh,zoneSpeed,holdSeconds:heldSeconds?.toFixed(4),
    boosts:best.boosts,drifts:best.drifts,points:best.points,splits:best.splits,apex:best.apex,
    passes:best.passes,streak:best.streak,maxChain:best.maxChain,load,style,frames,tries};
}
if(!isMainThread){
  const game=require('./engine.cjs'),pilot=require('./pilot.cjs');
  assert.equal(game.stages.length,180);
  assert.equal(game.carSpecs.length,boundaries.length);
  for(const car of workerData){
    const rows=game.stages.map(stage=>simulate(car,stage,game,pilot));
    parentPort.postMessage(rows);
  }
}else{
  const workers=Math.min(6,availableParallelism());
  const cars=Array.from(boundaries.keys());
  async function run(){
    const all=[];
    await Promise.all(Array.from({length:workers},(_,idx)=>new Promise((resolve,reject)=>{
      const worker=new Worker(__filename,{workerData:cars.filter((_,i)=>i%workers===idx)});
      worker.on('message',rows=>{
        all.push(...rows);
        console.log(rows[0].model,rows.filter(r=>r.stars===3).length+' × 3★',
          rows.filter(r=>r.stars===2).length+' × 2★',all.length+'/3780');
      });
      worker.on('error',reject);
      worker.on('exit',n=>n?reject(Error('worker '+n)):resolve());
    })));
    all.sort((a,b)=>a.car-b.car||a.stage-b.stage);
    assert.equal(new Set(all.map(r=>r.car+'/'+r.stage)).size,3780);
    if(process.argv[2])fs.writeFileSync(process.argv[2],[Object.keys(all[0]),...all.map(Object.values)].map(row=>row.join(',')).join('\n')+'\n');
    assert.equal(all.filter(r=>r.stars!==r.expected).length,0);
    assert.equal(all.filter(r=>r.stars===3).length,3345);
    assert.equal(all.filter(r=>r.stars===2).length,435);
    console.log('PASS 3780/3780, attempts:',all.reduce((sum,r)=>sum+r.tries,0));
  }
  run().catch(e=>{console.error(e);process.exitCode=1});
}
