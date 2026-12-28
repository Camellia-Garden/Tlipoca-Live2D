// Compare actual composited pixels with a second render that skips just the
// glTF geometry. Across the opaque spirit only the intended grip may differ.
module.exports=async function ghostCoverage(){
  const {spiritSurface}=await import('/spirit.js'),surface=spiritSurface();
  const {model,player,draw}=tlipoca,info=model.canvasinfo;
  const c=document.querySelector('canvas'),gl=c.getContext('webgl');
  const base=gl.getParameter(gl.CURRENT_PROGRAM),elements=gl.drawElements;
  const select=o=>document.querySelector('[data-id="ParamOutfit"] button[value="'+o+'"]').click();
  const result={frames:0,probes:0,blocked:0,hand:0};
  function check(label){
    const p=tlipoca.scene.spirit;
    const s=Math.min(c.width/(info.CanvasWidth+50),c.height/(info.CanvasHeight+72));
    const x=c.width/2+(p.x-info.CanvasOriginX)*s,y=(info.CanvasHeight-18-p.y)*s;
    const left=Math.max(0,Math.floor(x-300*s)),bottom=Math.max(0,Math.floor(y-440*s));
    const w=Math.min(c.width-left,Math.ceil(600*s)),h=Math.min(c.height-bottom,Math.ceil(720*s));
    const capture=()=>{
      const data=new Uint8Array(4*w*h);
      gl.readPixels(left,bottom,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    };
    const real=capture();
    let skipped=0;
    gl.drawElements=function(...args){
      if(gl.getParameter(gl.CURRENT_PROGRAM)===base)elements.apply(gl,args);
      else skipped++;
    };
    try{draw()}finally{gl.drawElements=elements}
    if(!skipped)throw Error('Missing arm pass');
    const reference=capture();
    const mask=surface(p).getContext('2d').getImageData(0,0,480,640).data;
    const cos=Math.cos(p.rotation),sin=Math.sin(p.rotation);
    result.frames++;
    for(let j=12;j<638;j+=8)for(let i=12;i<470;i+=8){
      // Skip the antialiased edge and the first few source texels inside it.
      const k=(i+j*480)*4+3;
      if(mask[k]<255||mask[k-32]<255||mask[k+32]<255||mask[k-15360]<255||mask[k+15360]<255)continue;
      const dx=(i-240)*.8*p.sx,dy=(j-216)*.8*p.sy;
      const X=Math.floor(x+(dx*cos-dy*sin)*s)-left,Y=Math.floor(y-(dx*sin+dy*cos)*s)-bottom;
      if(X<0||X>=w||Y<0||Y>=h)continue;
      const o=(X+Y*w)*4;
      const error=Math.max(...[0,1,2,3].map(n=>Math.abs(real[o+n]-reference[o+n])));
      if(j>p.contact*640-6){
        if(error>5)result.hand++;
        continue;
      }
      result.probes++;
      if(error>5){
        result.blocked++;
        result.first??={label,i,j,error};
      }
    }
  }
  // Count how much of the actual silhouette survives the character pass.
  // Omitting only the spirit quad preserves the pole, hands and shiver marks.
  function visibleFraction(t){
    player.sample(t,'Reap',t);
    const {spirit:p}=tlipoca.scene;
    const {width:w,height:h}=c;
    const s=Math.min(w/(info.CanvasWidth+50),h/(info.CanvasHeight+72));
    const pixels=()=>{
      const data=new Uint8Array(4*w*h);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    };
    const real=pixels(),upload=gl.texImage2D,arrays=gl.drawArrays;
    let texture,omitted=0;
    gl.texImage2D=function(...args){
      texture=gl.getParameter(gl.TEXTURE_BINDING_2D);
      upload.apply(gl,args);
    };
    gl.drawArrays=function(...args){
      if(texture&&gl.getParameter(gl.TEXTURE_BINDING_2D)===texture)omitted++;
      else arrays.apply(gl,args);
    };
    try{draw()}finally{gl.texImage2D=upload;gl.drawArrays=arrays}
    if(!omitted)throw Error('Missing spirit quad');
    const bg=pixels();
    const differs=k=>Math.abs(real[k]-bg[k])+Math.abs(real[k+1]-bg[k+1])+
      Math.abs(real[k+2]-bg[k+2])+Math.abs(real[k+3]-bg[k+3])>24;
    let changed=0;
    for(let k=0;k<real.length;k+=4)if(differs(k))changed++;
    if(p.behind){
      // Overall exposure alone cannot tell whether the shaft crosses an
      // eye. Probe both squeezed lids and the quivering mouth separately.
      const cx=w/2+(p.x-info.CanvasOriginX)*s,cy=(info.CanvasHeight-18-p.y)*s;
      const cos=Math.cos(p.rotation),sin=Math.sin(p.rotation);
      for(const [x,y] of [[19,-29],[83,-27],[50,-2]]){
        let seen=0,n=0;
        for(let i=-12;i<=12;i+=3)for(let j=-9;j<=9;j+=3){
          const a=(x+i)*p.sx,b=(y+j)*p.sy;
          const X=Math.floor(cx+(a*cos-b*sin)*s),Y=Math.floor(cy-(a*sin+b*cos)*s);
          if(differs((X+w*Y)*4))seen++;
          n++;
        }
        if(seen<n*.8)throw Error('Hidden spirit face '+[t,x,y,seen,n]);
      }
    }
    const alpha=surface(p).getContext('2d').getImageData(0,0,480,640).data;
    let area=0;
    for(let k=3;k<alpha.length;k+=4)area+=alpha[k]/255;
    return changed/(area*p.sx*p.sy*(s*.8)**2);
  }
  // Read the actual camera uniforms and the two opaque kitten passes.
  // Changing the size of the weapon must not change the portrait scale.
  const uniform=id=>gl.getUniform(base,gl.getUniformLocation(base,id));
  result.lockedFrames=0;result.catFrames=0;result.emergence=[];
  function checkStaging(){
    player.sample(0);
    const view=()=>[...uniform('scale'),...uniform('center')].join(',');
    const reference=view();
    for(const t of [.18,.7,1.28,1.82,2.45,2.68,3.15,3.86,4.4,4.55,4.96,5.12,5.8,6.25,8.7,9.75,11.9,13.32]){
      player.sample(t,'Reap',t);
      if(view()!==reference)throw Error('Camera moved during Reap at '+t);
      result.lockedFrames++;
    }
    const arrays=gl.drawArrays;
    let count,skip=false;
    const pixels=()=>{const data=new Uint8Array(c.width*c.height*4);
      gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,data);return data};
    gl.drawArrays=function(...args){
      if(gl.getParameter(gl.CURRENT_PROGRAM)===base&&uniform('part')===-6){
        if(uniform('opacity')!==1)throw Error('Transparent kitten');
        if(skip)return;
        count++;
      }
      arrays.apply(gl,args);
    };
    try{
      for(const t of [.1,1.55,1.88,2.03,2.25,2.6,3.12,3.6,3.82,4.31,5.48,8.7,10.35,11.46,12.67,13.5,14.83]){
        count=0;
        player.sample(t,'Happy',t);
        const cat=tlipoca.scene.kitten;
        if(count!==(cat?2:0)||t===5.48&&cat?.nest!==1||t===2.6&&!(cat?.rise>0&&cat.rise<.5))
          throw Error('Bad kitten lift '+[t,count,cat?.rise]);
        result.catFrames++;
      }
      // Compare the completed frame with the identical pose minus just
      // the two cat passes. Measure actual exposure, including cuff depth.
      const area=[];
      for(const t of [2.05,2.42,2.76,3.14,3.61,3.93]){
        player.sample(t,'Happy',t);
        const real=pixels();skip=true;draw();skip=false;
        const bg=pixels();let changed=0;
        for(let i=0;i<real.length;i+=4){
          if(Math.abs(real[i]-bg[i])+Math.abs(real[i+1]-bg[i+1])+Math.abs(real[i+2]-bg[i+2])>24)changed++;
        }
        area.push(changed);
      }
      result.emergence.push(area);
      if(area[0]||!area[1]||area[1]>.22*area[5]||area[2]>.65*area[5]||area[4]<area[5]*.78||
        area.slice(1,5).some((v,i)=>v<=area[i]))throw Error('Abrupt cat reveal '+area);
    }finally{gl.drawArrays=arrays}
  }
  result.visible=[];
  const refs=(await (await fetch('Tlipoca.model3.json')).json()).FileReferences.Motions;
  const lengths={};
  for(const id of Object.keys(tlipoca.reactions))lengths[id]=(await (await fetch(refs[id][0].File)).json()).Meta.Duration;
  // A release must finish stowing the scythe before the one visible sigh.
  // Inspect both a normal motion and the reset from the held grip.
  function checkRelief(manual){
    const step=.06;
    let count=0,started=false,finished=false,previous=0;
    if(manual){
      player.sample(0,'Reap',lengths.Reap*.48);
      document.querySelector('#reset').click();
    }
    for(let i=0;i<=48;i++){
      if(manual)player.tick(i*step*1000);
      else player.sample(i*step,'Reap',lengths.Reap-2.7+i*step);
      const {spirit:p,weapon:w}=tlipoca.scene;
      const relief=p.weight('relief'),breath=p.weight('exhale');
      if(relief&&(w?.blade||w?.handle||w?.spool))throw Error('Relief before the scythe disappeared');
      if(relief>.8){
        const phase=breath/relief;
        if(finished||phase<previous)throw Error('Repeated sigh');
        started=true;previous=phase;
        if(phase>.12&&phase<.86)count++;
      }else if(started)finished=true;
    }
    const {spirit:p}=tlipoca.scene;
    if(!finished||count<4||p.behind||p.weight('fright')||p.weight('relief')||p.weight('exhale'))
      throw Error('Incomplete recovery '+[manual,count]);
    return count;
  }
  result.sighs=[];
  for(const o of [0,1]){
    select(o);
    checkStaging();
    const fractions=[5,5.81,6.21,6.78,7.63,8.42,9.37,10.48,11.68,11.9,13.32].map(visibleFraction);
    result.visible.push(fractions);
    if(fractions[0]<.8||fractions.at(-1)<.8||fractions.slice(1,-1).some(v=>v<.33||v>.61))
      throw Error('Scythe shelter '+JSON.stringify(result.visible));
    result.sighs.push([checkRelief(false),checkRelief(true)]);
    player.sample(13,'Reap',13);
    check([o,'Reap',13,'sigh']);
    for(const [id,t,k] of [['Happy',3.41,'shine'],['Happy',5.54,'content'],['Vow',2,'pledge'],['Vow',2,'content']]){
      player.sample(t,id,t);
      if(tlipoca.scene.spirit.weight(k)<.82)throw Error('Missing companion cue '+[o,id,t,k]);
    }
    for(const id of ['Vow','Happy','Shy','Grab','Pat','Fluster','Dismay','Cuddle','Spin','Sulky','Dream','Reach']){
      for(const t of [.37,.58,.71,.82,.96,1.15,1.42,2.24,2.48,2.73,3.94,lengths[id]*.48,...[1.58,1.24,.94,.71,.51,.27].map(v=>lengths[id]-v)]){
        player.sample(t,id,t);
        check([o,id,t]);
      }
    }
    player.sample(0,'Cuddle',2.3);player.state.hold=true;
    let now=0;
    for(const id of ['Sulky','Cuddle','Shy','Grab','Pat','Fluster','Sleep','Dream','Dismay','Reach','Cuddle']){
      player.play(id);
      for(let i=0;i<33;i++){
        player.tick(now+=50);
        if(i%3===1)check([o,id,i,'switch']);
      }
    }
    player.state.hold=false;
  }
  select(0);player.sample(0);
  if(result.blocked||!result.hand||result.probes<50000)throw Error(JSON.stringify(result));
  return result;
};
