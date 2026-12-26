// Read the rendered face after lighting, overlays, UV sampling and final display projection.
module.exports=async function facialPixels(){
  const {player,snapshot,model,reactions}=tlipoca;
  const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl');
  const select=(id,value)=>document.querySelector('[data-id="'+id+'"] button[value="'+value+'"]').click();
  player.sample(0);select('zoom',1);
  const w=canvas.width,h=canvas.height,s=Math.min(w/850,h/860);
  const patch=Math.floor(540*s),pixels=new Uint8Array(patch*patch*4);
  const {PixelsPerUnit:ppu,CanvasOriginX:ox,CanvasOriginY:oy}=model.canvasinfo;
  const pose=()=>{
    const state=snapshot();
    if(state.params.ParamCheek!==0||state.params.ParamBrowLY!==0||state.params.ParamBrowRY!==0)
      throw Error('Facial offset');
    const v=state.meshes.find(m=>m.id==='Face_Base').vertices;
    return [ox+v[0]*ppu,oy-v[1]*ppu,Math.atan2(v[1]-v[3],v[2]-v[0])];
  };
  const [rx,ry,ra]=pose();
  function readFace(three){
    const [x,y,a]=pose(),c=Math.cos(a-ra),r=Math.sin(a-ra);
    const X=Math.floor((w-patch)/2),Y=Math.floor((h-patch)/2);
    gl.readPixels(X,Y,patch,patch,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const offset=(u,v)=>{
      const sx=x+c*(u-rx)-r*(v-ry),sy=y+r*(u-rx)+c*(v-ry);
      return 4*(Math.floor(w/2+(sx-666)*s)-X+patch*(Math.floor(h/2+(403-sy)*s)-Y));
    };
    const eyes=three?[[755,471],[581,446],[578,493]]:[[755,471],[581,462]];
    const red=eyes.map(([cx,cy])=>{
      let count=0;
      for(let j=-13;j<=13;j++)for(let i=-19;i<=19;i++){
        const k=offset(cx+i,cy+j);
        // The closed lash and its antialiasing are warm brown (R-G up to 64).
        if(pixels[k]-pixels[k+1]>72&&pixels[k]>100)count++;
      }
      return count;
    });
    // Track the dark brow stroke in a small window at three separate abscissas per brow.
    const brow=[[564,380],[573,378],[581,378],[756,389],[764,390],[772,391]].map(([bx,by])=>{
      let sum=0,total=0;
      for(let i=-2;i<=2;i++){
        const white=Math.max(pixels[offset(bx+i,by-7)+1],pixels[offset(bx+i,by+7)+1]);
        for(let j=-6;j<=6;j++){
          const strength=Math.max(0,white-pixels[offset(bx+i,by+j)+1]-14);
          sum+=strength*j;total+=strength;
        }
      }
      if(!total)throw Error('Missing brow '+bx);
      return sum/total;
    });
    // Compare the central lash to its two ends, independently of the head tilt.
    const lash=[733,761,789].map(x=>{
      let sum=0,n=0;
      for(let i=-2;i<=2;i++)for(let y=446;y<504;y++){
        if(pixels[offset(x+i,y)+1]<90){sum+=y;n++}
      }
      return sum/n;
    });
    let leak=0;
    for(const [cx,cy] of eyes)for(let y=-17;y<=29;y++)for(let x=-23;x<=23;x++){
      const k=offset(cx+x,cy+y);
      if(pixels[k]-pixels[k+1]>78&&pixels[k]>125)leak++;
    }
    // Read inside the lips and below the eye in the moving face frame.
    // The spirit is white, the lips are inked and the blush is warm.
    const mean=(cx,cy,r)=>{
      let green=0,n=0;
      for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
        green+=pixels[offset(cx+i,cy+j)+1];n++;
      }
      return green/n;
    };
    const lips=mean(665,574,2),cheek=mean(745,528,6);
    return {red,brow,leak,lips,cheek,arc:(lash[0]+lash[2])/2-lash[1]};
  }
  let maxBrowDrift=0,minOpenRatio=1,combinations=0;
  for(const outfit of [0,1])for(const mode of [0,1]){
    player.sample(0);select('ParamOutfit',outfit);select('ParamEyeMode',mode);
    const ref=readFace(mode);
    for(const action of Object.keys(reactions)){
      player.sample(1.8,action,action==='Happy'?5.84:2.24);
      const {red,brow,arc,leak,lips,cheek}=readFace(mode);
      const covered=action==='Sulky'||action==='Dream';
      if((lips>250)!==covered)throw Error('Lip coverage '+[action,outfit,mode,lips]);
      if((ref.cheek-cheek>12)!==(action==='Shy'))throw Error('Cheek color '+[action,outfit,mode,ref.cheek-cheek]);
      const closed=action==='Sleep'||action==='Happy';
      if(closed&&(leak>3||!(action==='Happy'?arc>1:arc<0)))
        throw Error('Closed lid '+[action,outfit,mode,arc,leak]);
      red.forEach((value,i)=>{
        if(closed?value>3:value<ref.red[i]*.65)throw Error('Iris '+[action,outfit,mode,i,value,ref.red[i]]);
        if(!closed)minOpenRatio=Math.min(minOpenRatio,value/ref.red[i]);
      });
      brow.forEach((value,i)=>{
        const diff=Math.abs(value-ref.brow[i]);
        if(diff>1.6)throw Error('Brow '+[action,outfit,mode,i,diff]);
        maxBrowDrift=Math.max(maxBrowDrift,diff);
      });
      combinations++;
    }
  }
  player.sample(0);select('ParamEyeMode',0);select('ParamOutfit',0);select('zoom',0);
  return {combinations,maxBrowDrift,minOpenRatio};
};
