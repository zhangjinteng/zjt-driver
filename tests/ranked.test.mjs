import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.slice(html.indexOf('const leagueTiers='),html.indexOf('// End ranked rules'));
const {leagueTiers,leagueName,readLeague,scoreRanked,seasonPayout,gearAllowed,drawRankedTrack}=
  runInNewContext(source+'\n({leagueTiers,leagueName,readLeague,scoreRanked,seasonPayout,gearAllowed,drawRankedTrack})');
const start=(score,more={})=>readLeague({score,...more},100);

test('Nine tiers, all 36 scoring cells, five subdivisions and uncapped legend',()=>{
  const points=[[20,5,5,0],[20,5,5,-5],[20,5,0,-10],[20,5,-5,-15],[20,5,-10,-18],
    [20,5,-12,-20],[20,5,-15,-22],[20,5,-16,-25],[20,5,-18,-28]];
  assert.equal(leagueTiers.length,9);
  points.forEach((row,i)=>{
    assert.equal(leagueTiers[i].pace,110+i*5);
    row.forEach((delta,j)=>assert.equal(scoreRanked(start(i*500+250),j+1).delta,delta));
    if(i<8)for(const [j,roman] of [...'ⅤⅣⅢⅡⅠ'].entries()){
      for(const edge of [0,99])assert.equal(leagueName(i*500+100*j+edge),leagueTiers[i].name+' '+roman);
    }
  });
  assert.equal(leagueName(4000),'传奇车神');
  assert.equal(scoreRanked(start(9999),1).after,10019);
});

test('Streak, clean race and personal best stack up to 10 points',()=>{
  const s=start(0);
  for(const bonus of [0,3,5,5,8])assert.equal(scoreRanked(s,1).bonus,bonus);
  assert.equal(scoreRanked(s,1,{pb:true,clean:true}).delta,30);
  assert.equal(scoreRanked(s,2,{pb:true,clean:true}).delta,10);
  assert.equal(s.streak,0);
  assert.equal(s.record,6);
});

test('Three starts protect the tier floor, next loss after three is halved, cards are optional',()=>{
  const s=start(480);
  scoreRanked(s,1);
  assert.equal(s.shield,3);
  for(let i=0;i<3;i++)assert.equal(scoreRanked(s,4).after,500);
  assert.equal(scoreRanked(s,4).delta,-2);
  assert.equal(scoreRanked(start(0),4).delta,0);
  const d=start(2290,{cards:1,auto:false});
  assert.equal(scoreRanked(d,4).delta,-18);
  d.auto=true;
  assert.equal(scoreRanked(d,4).delta,0);
  assert.equal(d.cards,0);
  assert.equal(scoreRanked(d,3).delta,-10);
  assert.equal(scoreRanked(d,4).delta,-9);
  assert.equal(scoreRanked(d,4).delta,-18);
});

test('Exits count as fourth without a finish, streak, card or bonus',()=>{
  const s=start(4300,{cards:1,streak:5,losses:3});
  assert.equal(scoreRanked(s,1,{exit:true,pb:true,clean:true}).delta,-28);
  assert.deepEqual([s.starts,s.finishes,s.played,s.streak,s.wins,s.cards],[1,0,0,0,0,1]);
});

test('Promotion series survives reload, pays escrow once, and can be lost',()=>{
  for(const goal of [2000,2500,3000,3500,4000]){
    const s=start(goal-15);
    assert.equal(scoreRanked(s,1).after,goal-1);
    assert.equal(s.series.bank,goal+5);
    scoreRanked(s,2);
    const resumed=readLeague(JSON.parse(JSON.stringify(s)),101);
    assert.equal(scoreRanked(resumed,1).after,goal+30);
    assert.equal(resumed.series,undefined);
    assert.equal(resumed.shield,3);
    scoreRanked(s,4);
    scoreRanked(s,4,{exit:true});
    assert.ok(s.score<goal);
    assert.equal(s.series,undefined);
    assert.equal(s.shield,0);
  }
});

test('Season boundaries preserve score, best, series and items, skip idle seasons and pay once',()=>{
  const gold=[100,200,300,450,600,800,1000,1300,1800],power=[5,10,15,20,25,30,40,50,60];
  gold.forEach((coins,i)=>{
    const s=start(500*i,{played:1});
    const active=readLeague(s,129);
    assert.equal(active.season,1);
    const next=readLeague(active,130);
    assert.equal(next.score,s.score);
    assert.equal(next.played,0);
    assert.equal(seasonPayout(next).coins,coins);
    assert.equal(seasonPayout(next,true).power,power[i]);
    assert.equal(seasonPayout(readLeague(next,220),true).count,0);
    assert.equal(gearAllowed(next,8,'title'),i===8);
  });
  const s=start(1995,{cards:4,best:3001,gear:{paint:6}});
  scoreRanked(s,1);
  const next=readLeague(s,190);
  assert.equal(next.records.length,1);
  assert.equal(next.series.bank,2015);
  assert.equal(next.best,3001);
  assert.equal(next.cards,4);
  assert.equal(next.gear.paint,6);
});

test('Random selection uses only owned tracks and avoids immediate repeats',()=>{
  assert.equal(drawRankedTrack([2],2),2);
  assert.equal(drawRankedTrack([0,1,2,49],1,()=>0),0);
  assert.equal(drawRankedTrack([0,1,2,49],1,()=>0.999),49);
  assert.equal(drawRankedTrack([0,1,2,49],1,()=>0.5),2);
});
