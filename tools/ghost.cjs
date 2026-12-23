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
    const {spirit:p,wide}=tlipoca.scene;
    const {width:w,height:h}=c;
    const s=Math.min(w/(info.CanvasWidth+50+wide*1100),h/(info.CanvasHeight+72+wide*362));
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
    let changed=0;
    for(let k=0;k<real.length;k+=4){
      if(Math.abs(real[k]-bg[k])+Math.abs(real[k+1]-bg[k+1])+Math.abs(real[k+2]-bg[k+2])+Math.abs(real[k+3]-bg[k+3])>24)changed++;
    }
    const alpha=surface(p).getContext('2d').getImageData(0,0,480,640).data;
    let area=0;
    for(let k=3;k<alpha.length;k+=4)area+=alpha[k]/255;
    return changed/(area*p.sx*p.sy*(s*.8)**2);
  }
  result.visible=[];
  const refs=(await (await fetch('Tlipoca.model3.json')).json()).FileReferences.Motions;
  const lengths={};
  for(const id of Object.keys(tlipoca.reactions))lengths[id]=(await (await fetch(refs[id][0].File)).json()).Meta.Duration;
  for(const o of [0,1]){
    select(o);
    const fractions=[1.3,2.5,4.2,7.9,10.18].map(visibleFraction);
    result.visible.push(fractions);
    if(fractions[0]<.8||fractions[4]<.8||fractions.slice(1,4).some(v=>v<.025||v>.61))
      throw Error('Scythe shelter '+JSON.stringify(result.visible));
    for(const [id,t,k] of [['Happy',1.55,'shine'],['Happy',2.72,'content'],['Vow',2,'pledge'],['Vow',2,'content']]){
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
