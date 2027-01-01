// Browser-side regression for the actual vertex buffers sent to WebGL.
// Inverse rotation must recover the neutral artist coordinates in both eye modes.
module.exports=async function checkFace(){
  const {model,moc}=tlipoca;
  const {createCast}=await import('/ensemble.js');
  const {compileClip,gestureAmount}=await import('/animation.js');
  const read=async url=>(await fetch(url)).json();
  const refs=(await read('Tlipoca.model3.json')).FileReferences;
  const parts=await read('cast.json'),reactions=await read('reactions.json');
  if(parts.pink)throw Error('Unexpected blush layer');
  const m=Live2DCubismCore.Model.fromMoc(moc),p=m.parameters,d=m.drawables,ci=m.canvasinfo;
  m.update();
  const rig=createCast(m,parts,reactions,()=>{},tlipoca.rig);
  const rest=d.vertexPositions.map(v=>v.slice());
  const ids=d.ids.map((id,i)=>/^(Face_Base|Brow_[AB]|Eye_.*|Mouth|Cheek_Mark|Lid_.*)$/.test(id)?i:-1).filter(i=>i>=0);
  if(ids.length!==11)throw Error('Face mesh coverage '+ids.length);
  const clips={};
  for(const [id,[ref]] of Object.entries(refs.Motions)){
    const raw=await read(ref.File);
    if(raw.Curves.some(c=>/^(ParamCheek|ParamBrow)/.test(c.Id)))throw Error('Unwanted facial warp '+id);
    clips[id]=compileClip(raw);
  }
  let maxError=0,samples=0,peakShoulderTravel=0,minAreaRatio=Infinity,maxAreaRatio=0;
  const garments=d.ids.map((id,i)=>/^(Maid_Dress|Maid_Bow)$/.test(id)?i:-1).filter(i=>i>=0);
  const area=(v,a,b,c)=>(v[2*b]-v[2*a])*(v[2*c+1]-v[2*a+1])-(v[2*b+1]-v[2*a+1])*(v[2*c]-v[2*a]);
  const px=ci.PixelsPerUnit;
  // Independently track a point inside each garment, then compare it to
  // the actual render calls. A constant bone length cannot detect a sliding root.
  let maxShoulderOffset=0;
  function attachment(id,x,y=951){
    const i=d.ids.indexOf(id),tri=d.indices[i],v=rest[i];
    const point=[(x-ci.CanvasOriginX)/px,(ci.CanvasOriginY-y)/px];
    const cross=(a,b)=>(v[2*a]-point[0])*(v[2*b+1]-point[1])-(v[2*a+1]-point[1])*(v[2*b]-point[0]);
    for(let j=0;j<tri.length;j+=3){
      const a=tri[j],b=tri[j+1],c=tri[j+2],total=area(v,a,b,c);
      if(Math.abs(total)<1e-10)continue;
      const weights=[cross(b,c)/total,cross(c,a)/total,cross(a,b)/total];
      if(Math.min(...weights)<-1e-5)continue;
      return ()=>{
        const live=rig.vertices(i);
        const sum=k=>[a,b,c].reduce((s,n,l)=>s+live[n*2+k]*weights[l],0);
        return [ci.CanvasOriginX+px*sum(0),ci.CanvasOriginY-px*sum(1)];
      };
    }
    throw Error('Missing garment surface '+id);
  }
  const pins=[498,830].map(x=>attachment('Maid_Dress',x));
  const head=attachment('Face_Base',665,461),chest=attachment('Maid_Dress',664,860);
  const waist=attachment('Maid_Dress',664,1270),hem=attachment('Maid_Dress',664,1680);
  const cycle=[];
  function inspect(values,time=0,layers=[],idle=false){
    p.values.set(p.defaultValues);
    for(const [id,value] of Object.entries(values))p.values[p.ids.indexOf(id)]=value;
    m.update();
    const past=delay=>clips.Idle.sample(time+clips.Idle.length-delay).ParamBreath-values.ParamBreath;
    const scene=rig.prepare({time,layers,breathTrail:[past(.145),past(.29)]});
    if(idle){
      const [a,b]=scene.arms.map(arm=>arm.origin);
      const wrists=scene.arms.map(({wx,wy,sx,sy,origin,rotation:[c,s]})=>
        origin[1]+(wx-sx)*s+(wy-sy)*c);
      cycle.push({leftWrist:wrists[0],rightWrist:wrists[1],air:values.ParamBreath,head:head()[1],chest:chest()[1],
        waist:waist()[1],hem:hem()[1],width:b[0]-a[0],shoulder:(a[1]+b[1])/2});
    }
    if(scene.arms.length!==2||scene.reaper)throw Error('Wrong arm rig');
    for(const [side,{origin:[x,y]}] of scene.arms.entries()){
      const [tx,ty]=pins[side]();
      const gap=Math.hypot(x-tx,y-ty);
      if(!(gap<12))throw Error('Shoulder offset '+[time,side,gap,layers[0]?.name]);
      maxShoulderOffset=Math.max(maxShoulderOffset,gap);
    }
    for(const k of garments){
      const tri=d.indices[k],v=rig.vertices(k),raw=d.vertexPositions[k];
      for(let j=0;j<tri.length;j+=3){
        const a=tri[j],b=tri[j+1],c=tri[j+2];
        const original=area(raw,a,b,c);
        if(Math.abs(original)*px*px<1)continue;
        const ratio=area(v,a,b,c)/original;
        if(!(ratio>.1))throw Error('Fold '+[d.ids[k],layers[0]?.name,time,j,ratio]);
        minAreaRatio=Math.min(minAreaRatio,ratio);maxAreaRatio=Math.max(maxAreaRatio,ratio);
      }
      for(let j=0;j<v.length;j+=2)peakShoulderTravel=Math.max(peakShoulderTravel,Math.hypot(v[j]-raw[j],v[j+1]-raw[j+1])*px);
    }
    for(const arm of scene.arms){
      if(!Number.isFinite(arm.wx+arm.wy)||Math.abs(Math.hypot(...arm.positions[1].map((v,i)=>v-arm.positions[0][i]))-.336)>.00001)
        throw Error('Detached upper arm');
    }
    const i=d.ids.indexOf('Face_Base'),v=rig.vertices(i),neutral=rest[i];
    const axis=a=>Math.atan2(a[3]-a[1],a[2]-a[0]);
    const theta=axis(v)-axis(neutral),c=Math.cos(theta),s=Math.sin(theta);
    for(const k of ids){
      const flat=rig.vertices(k),src=rest[k];
      for(let j=0;j<flat.length;j+=2){
        const dx=src[j]-neutral[0],dy=src[j+1]-neutral[1];
        const error=px*Math.hypot(flat[j]-v[0]-dx*c+dy*s,flat[j+1]-v[1]-dx*s-dy*c);
        if(!(error<.01))throw Error(d.ids[k]+' distortion '+error);
        maxError=Math.max(maxError,error);
      }
    }
    samples++;
  }
  for(const [name,clip] of Object.entries(clips)){
    if(reactions[name]){
      const peak=clip.sample(clip.length*.48);
      if(name==='Victory'&&(reactions[name].drop>0||reactions[name].slope>0||reactions[name].shadow||
        peak.ParamMouthForm<0))throw Error('Harsh proud expression');
      if(name==='Reap'&&(reactions[name].drop||reactions[name].slope||reactions[name].shadow||
        peak.ParamMouthOpenY||peak.ParamMouthForm))throw Error('Scythe expression must stay neutral');
      const expected=['Sleep','Happy'].includes(name)?0:1;
      if(clip.length<7||clip.length-reactions[name].onset-reactions[name].release<4.5)
        throw Error('Truncated pose '+name);
      if((peak.ParamMouthForm>0)!==(name==='Happy'))throw Error('Unexpected smile '+name);
      if(name==='Happy'&&(peak.ParamMouthOpenY||peak.ParamMouthForm<.4||clip.sample(1).ParamEyeLOpen!==1||
         clip.sample(clip.length-1).ParamEyeLOpen!==1))throw Error('Kitten contact timing');
      if(peak.ParamEyeLOpen!==expected||peak.ParamEyeROpen!==expected)throw Error('Held eye '+name);
    }
    let partial=0;
    for(let i=0;i<=Math.round(clip.length*60);i++){
      const time=i/60;
      const pose=clip.sample(time);
      if(reactions[name]&&((reactions[name].mouth!=='still'&&!parts[reactions[name].mouth])||
         pose.ParamMouthForm<-.25||pose.ParamMouthForm>(name==='Happy'?.48:0)||
         pose.ParamMouthOpenY<0||pose.ParamMouthOpenY>.23))throw Error('Overstated expression '+name);
      partial=[pose.ParamEyeLOpen,pose.ParamEyeROpen].some(v=>v>.001&&v<.999)?partial+1:0;
      if(partial>16)throw Error('Stuck lid '+name);
      const spec=reactions[name];
      const layers=spec?[{name,elapsed:time,amount:gestureAmount(time,clip.length,spec),returning:time>clip.length-spec.release}]:[];
      inspect({...clips.Idle.sample(time),...pose,ParamOutfit:0,ParamEyeMode:i%2},time,layers,name==='Idle');
    }
  }
  for(const x of [-1,1])for(const y of [-1,1])for(const breath of [0,1])
    inspect({ParamAngleZ:-22*x,ParamAngleY:20*y,ParamBodyAngleZ:-7.6*x,ParamBreath:breath,
      ParamEyeLOpen:0,ParamEyeROpen:0,ParamEyeMode:breath,ParamOutfit:0});
  if(model===m)throw Error('Test mutated viewer');
  m.release();
  if(peakShoulderTravel<20)throw Error('Static shoulders');
  // Compare the silhouette over the full 60 Hz loop in portrait units.
  // This catches rigid vertical bobbing even when the parameter curve looks fine.
  const span={};
  for(const key of Object.keys(cycle[0])){
    const trace=cycle.map(frame=>frame[key]);
    span[key]=Math.max(...trace)-Math.min(...trace);
    if(Math.abs(trace.at(-1)-trace[0])>.001)throw Error('Loop seam '+key);
    if(trace.some((v,i)=>i&&Math.abs(v-trace[i-1])>.8))throw Error('Idle jump '+key);
  }
  const peaks=cycle.filter(({air},i)=>air>cycle[i-1]?.air&&air>=cycle[i+1]?.air);
  const wrist=Math.max(span.leftWrist,span.rightWrist);
  if(peaks.length!==7||!(span.chest>25&&span.chest<32&&span.head>11&&span.head<.7*span.chest&&
     span.shoulder>13&&span.shoulder<.75*span.chest&&span.waist<span.head&&span.hem<5&&
     span.width>4&&span.width<9&&wrist<span.chest*.34&&Math.min(span.leftWrist,span.rightWrist)>2))
    throw Error('Breathing shape '+JSON.stringify(span));
  return {samples,maxError,meshes:ids.length,peakShoulderTravel,maxShoulderOffset,minAreaRatio,maxAreaRatio,span};
};
