// Runs in the preview's browser, using a separate Core instance and the exported curves.
module.exports=async function measure(){
  const {compileClip}=await import('/animation.js');
  const refs=(await (await fetch('Tlipoca.model3.json')).json()).FileReferences;
  const clips={};
  for(const [name,[entry]] of Object.entries(refs.Motions)){
    const motion=await (await fetch(entry.File)).json();
    if(name!=='Idle'&&motion.Curves.some(c=>['ParamBreath','ParamGhostFloat'].includes(c.Id)))throw Error(name);
    if(name==='Idle'&&motion.Curves.some(c=>c.Segments[1]!==c.Segments.at(-1)))throw Error('Loop seam');
    clips[name]=compileClip(motion);
  }
  const m=Live2DCubismCore.Model.fromMoc(tlipoca.moc);
  const p=m.parameters,d=m.drawables,ci=m.canvasinfo;
  function pose(values){
    for(const [id,value] of Object.entries(values)){
      const i=p.ids.indexOf(id);
      if(i<0||!Number.isFinite(value)||value<p.minimumValues[i]||value>p.maximumValues[i])throw Error(id+' '+value);
      p.values[i]=value;
    }
    m.update();
  }
  pose(clips.Idle.sample(0));
  // Barycentric coordinates attach a landmark to a real ArtMesh triangle throughout the motion.
  function pin(id,x,y){
    const i=d.ids.indexOf(id),tri=d.indices[i],v=d.vertexPositions[i];
    const X=k=>ci.CanvasOriginX+ci.PixelsPerUnit*v[2*k],Y=k=>ci.CanvasOriginY-ci.PixelsPerUnit*v[2*k+1];
    for(let j=0;j<tri.length;j+=3){
      const a=tri[j],b=tri[j+1],c=tri[j+2];
      const det=(Y(b)-Y(c))*(X(a)-X(c))+(X(c)-X(b))*(Y(a)-Y(c));
      if(Math.abs(det)<1e-6)continue;
      const u=((Y(b)-Y(c))*(x-X(c))+(X(c)-X(b))*(y-Y(c)))/det;
      const w=((Y(c)-Y(a))*(x-X(c))+(X(a)-X(c))*(y-Y(c)))/det;
      if(Math.min(u,w,1-u-w)<-1e-5)continue;
      return ()=>[X,Y].map(f=>u*f(a)+w*f(b)+(1-u-w)*f(c));
    }
    throw Error('Landmark outside mesh '+id+' '+x+','+y);
  }
  const left=pin('Eye_Normal',581,461),right=pin('Eye_Fixed',753,470),chin=pin('Face_Base',663,622),
    mouth=pin('Mouth',664,574),collar=pin('Maid_Bow',663,758),hood=pin('Reaper_Hood',663,758),
    hem=pin('Maid_Dress',665,1745);
  const dist=([x,y],[u,v])=>Math.hypot(x-u,y-v);
  const lengths=()=>{
    const a=left(),b=right(),c=chin();
    return {eyeSpan:dist(a,b),eyeChin:dist([(a[0]+b[0])/2,(a[1]+b[1])/2],c),
      mouthChin:dist(mouth(),c),chinCollar:dist(c,collar()),chinHood:dist(c,hood())};
  };
  const base=lengths(),peakPercent={},rise={},samples={};
  for(const [name,get] of Object.entries({chin,collar,hem})){
    pose({ParamBreath:0});const y=get()[1];pose({ParamBreath:1});rise[name]=y-get()[1];
  }
  for(const [name,clip] of Object.entries(clips)){
    samples[name]=0;
    for(let i=0;i<=Math.round(clip.length*60);i++){
      const t=i/60;
      pose({...clips.Idle.sample(t),...clip.sample(t)});
      for(const [key,value] of Object.entries(lengths())){
        peakPercent[key]=Math.max(peakPercent[key]||0,100*Math.abs(value/base[key]-1));
      }
      for(const v of d.vertexPositions)for(let k=0;k<v.length;k++)if(!Number.isFinite(v[k]))throw Error('Non-finite vertex');
      samples[name]++;
    }
  }
  m.release();
  return {base,peakPercent,rise,samples};
};
