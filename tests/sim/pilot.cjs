// A gamepad driver. No writes to the simulation or race results.
// Aim at the centreline, preview braking distances, and plan drifts from objectives.
module.exports=function pilot(stage,r,track,field,{load=20,style=0}){
  const clamp=x=>Math.min(1,Math.max(-1,x));
  let next=0,until=0,sign=0,start=0;
  const max=k=>Math.max(0,...stage.goals.filter(g=>g.key===k&&!g.max).map(g=>g.target));
  const drifts=max("drifts"),bursts=max("boosts"),points=max("points"),chain=max("maxChain");
  const limit=stage.goals.find(g=>g.max)?.target??100;
  const zone=stage.radar;
  return ()=>{
    const v=r.v,offset=zone?r.s-zone.start:Infinity;
    let target=80;
    for(let x=0;x<=100;x+=10){
      const curvature=Math.max(.001,Math.abs(track.sample(r.s+x).k));
      target=Math.min(target,Math.sqrt(load*r.spec.grip/curvature+x*36));
    }
    const k=-track.sample(r.s+Math.max(4,v*.25)).k;
    const steer=clamp((k*v*(.9-.38*r.guidance)-r.x*.1-r.a*1.8-r.dir*r.slide*.4)/(.55*r.spec.grip));
    const turn=r.corners?.find(q=>q.meters<3&&q.center-r.s<52&&q.center>r.s);
    const need=r.drifts<drifts||r.points+r.chain<points||Math.max(r.chain,r.maxChain)<chain||r.boosts<bursts&&r.fuel<7;
    if(r.elapsed>next&&v>20&&(turn||need&&Math.abs(k)>.006&&Math.abs(r.x)<3)){
      until=r.elapsed+(chain>r.maxChain ? .62 : points>r.points ? .45 : .22);
      next=r.elapsed+1.6;
      sign=Math.sign(k)||1;
    }
    let hand=r.elapsed<until;
    // Save a press for the sprint strip on stages with a boost budget.
    const reserve=offset<0?1:0;
    if(!hand&&v>r.spec.speed*.92&&target>v+4&&r.fuel>4&&r.boosts<limit-reserve&&r.elapsed>start+.52)start=r.elapsed;
    let boost=r.elapsed<start+(r.boosts<bursts ? .2 : .49)&&start>0;
    if(stage.id===130)boost=r.s>=420&&r.s<506;
    if(bursts&&style){
      const time=r.elapsed-(style===1 ? .72 : .4),period=style===1 ? .54 : .39;
      boost=time>0&&time<bursts*period&&time%period<(style===1 ? .193 : .18);
    }
    let commit=boost&&style===2;
    if(zone&&offset>=-35&&r.s<zone.end){
      hand=false;
      boost=offset>=0&&(r.zoneSpeed<zone.kmh||r.heldSeconds<zone.hold);
      commit=boost;
    }
    const a=hand&&!commit?sign*.82:steer;
    const axis=a?Math.round((Math.sign(a)*.19+.81*a)*32767)/32767:0;
    return {axis:Math.fround(axis),gas:v<=target+1||hand||commit,
      brake:v>target+1&&!hand&&!commit,hand:hand&&!commit,boost};
  };
};
