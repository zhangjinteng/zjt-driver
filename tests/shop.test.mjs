import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function part(from,to){
  const i=html.indexOf(from),j=html.indexOf(to,i);
  assert.ok(i!==-1&&j>i,from);
  return html.slice(i,j);
}
// Exercise the shipped ledger, catalog and confirmation callback with a private save.
const core=[
  'const '+part('carSpecs=[','// The front and rear corners'),
  part('function readRaces()','function performanceBars('),
  part('const rankXP=','function renderLevel('),
  part('const chapterSize=','function stepOwned('),
  part('const dailyRewards=','function dailyState('),
  part('function catalogOrder(','function showCatalog('),
  part('function shopOffer(','function renderShopClass('),
  part('async function confirmBuy(','function leaveShop(')
].join('\n');
function session(save={}){
  const data={wallet:save,races:[]};
  const env={
    Hl:'redline',racesKey:'redline.races',eo:Array(50).fill({}),raceCost:5,driftTarget:3,
    Me:(v,a,b)=>Math.max(a,Math.min(v,b)),tasks:[],allAchievements:[],
    raceData:key=>data[key.split('.')[1]],saveRaceData:(key,saved)=>{data[key.split('.')[1]]=saved},
    ue:'shop',shopState:{kind:'cars',id:8},Zt:()=>({hidden:false}),
    withRaceLock:async action=>action(),dismissBuy(){},renderWallet(){}
  };
  const game=runInNewContext(core+'\n({carSpecs,carTier,carTiers,prices,shopOffer,readWallet,ownedIds,driverLevel,xpUntil,catalogOrder,confirmBuy,tunedCar,maxBoostKmh})',env);
  function setXP(amount){
    const race={at:1,car:0,track:1,elapsed:70,points:0,rank:1};
    data.races=Array(Math.floor(amount/40)).fill(race);
    if(amount%40)data.races.push({...race,rank:5-amount%40/10});
  }
  const offer=(id,kind='cars')=>game.shopOffer(kind,id,game.readWallet());
  return {...game,data,env,offer,setXP};
}

test('all eight classes use stable model IDs and the exact XP, price and full boost speeds',()=>{
  const s=session({coins:1888});
  assert.equal(s.carSpecs.length,21);
  assert.deepEqual(Array.from(s.carTiers.flatMap(t=>t.ids)).sort((a,b)=>a-b),[...s.carSpecs.keys()]);
  for(const [grade,price,level,threshold,speeds,ids] of [
    ['B',0,1,0,[242],[0]],['A',899,3,220,[247,248,247],[2,3,4]],['A+',1099,6,700,[254,252,254],[5,6,7]],
    ['S',1249,10,1620,[259,258,258],[16,19,20]],['S+',1399,15,3220,[263,264,263],[1,9,15]],
    ['SS',1549,20,5320,[269,268,270],[11,17,18]],['SS+',1700,25,7920,[274,275],[10,14]],
    ['SSS',1888,30,11020,[282,279,281],[8,12,13]]
  ]){
    assert.equal(s.xpUntil(s.driverLevel(0),level),threshold);
    for(const [index,id] of ids.entries()){
      const tier=s.carTier(id);
      assert.deepEqual([tier.grade,s.prices.cars[id],tier.level],[grade,price,level]);
      assert.equal('limit' in tier,false);
      assert.equal(s.maxBoostKmh(id),speeds[index]);
      if(!price){assert.ok(s.offer(id).owned);continue}
      s.setXP(threshold-10);
      assert.equal(s.xpUntil(s.offer(id).driver,level),10);
      assert.equal(s.offer(id).locked,true);
      assert.equal(s.offer(id).canBuy,false);
      s.setXP(threshold);
      assert.equal(s.offer(id).driver.level,level);
      assert.equal(s.offer(id).canBuy,true);
    }
  }
});

test('confirmation rechecks XP, funds and ownership inside the write lock',async()=>{
  const s=session({coins:1888});
  s.setXP(11020);
  assert.ok(s.offer(8).canBuy);
  s.env.withRaceLock=async action=>{s.setXP(11010);action()};
  await s.confirmBuy();
  assert.equal(s.data.wallet.coins,1888);
  assert.ok(!s.offer(8).owned);
  s.env.withRaceLock=async action=>action();
  s.setXP(11020);
  s.data.wallet.coins=1887;
  await s.confirmBuy();
  assert.equal(s.data.wallet.coins,1887);
  assert.ok(!s.offer(8).owned);
  s.data.wallet.coins=1888;
  await s.confirmBuy();
  assert.equal(s.data.wallet.coins,0);
  assert.ok(s.offer(8).owned);
  s.data.wallet.coins=2000;
  await s.confirmBuy();
  assert.equal(s.data.wallet.coins,2000);
  assert.deepEqual(Array.from(s.data.wallet.cars),[8]);
});

test('legacy SSS ownership, upgrades, stars, league and coins survive a low-level track purchase',async()=>{
  const s=session({coins:1000,cars:[8],upgrades:{8:[5,3,1]},league:{score:1934},
    career:{version:2,stars:Array(180).fill(3),chests:Array(6).fill(7)}});
  assert.ok(s.offer(8).owned&&!s.offer(8).locked&&!s.offer(8).canBuy);
  assert.ok(s.offer(12).locked);
  assert.deepEqual(Array.from(s.ownedIds('tracks')),[0,1,2]);
  assert.equal(s.prices.tracks.length,50);
  assert.equal(s.offer(3,'tracks').canBuy,true);
  Object.assign(s.env.shopState,{kind:'tracks',id:3});
  await s.confirmBuy();
  const saved=s.readWallet();
  assert.equal(saved.coins,701);
  assert.equal(saved.league.score,1934);
  assert.ok(saved.career.stars.every(n=>n===3)&&saved.career.chests.every(n=>n===7));
  assert.deepEqual(Array.from(s.ownedIds('cars',saved)),[0,8]);
  assert.deepEqual(Array.from(s.ownedIds('tracks',saved)),[0,1,2,3]);
  assert.deepEqual(Array.from(s.tunedCar(8,saved).levels),[5,3,1]);
});

test('class and ownership filters combine without changing the track list',()=>{
  const s=session({cars:[8,2]});
  const list=(filter,grade)=>Array.from(s.catalogOrder('cars',s.ownedIds('cars'),filter,grade));
  assert.deepEqual(list('all','').slice(0,4),[0,2,8,3]);
  assert.deepEqual(list('unowned','SSS'),[12,13]);
  assert.deepEqual(list('owned','SSS'),[8]);
  assert.deepEqual(list('owned','A+'),[]);
  assert.equal(s.catalogOrder('tracks',[0,1,2],'unowned','SSS').length,47);
});
