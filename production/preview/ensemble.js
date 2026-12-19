// Skin each cross section of a flared sleeve. UV zero is the wrist end.
// Keep pleat spacing near the cuff, vary the fullness of the fabric in depth.
export function sleevePoint(i,j,w,h,c,s,ax,ay,bend){
  const [bx,by,extended,curve,depth]=bend;
  const v=Math.max(0,(j-ay)/(1-ay)),f=v**1.65;
  const arch=Math.sin(Math.PI*v);
  const roll=curve*arch;
  const dx=(i-ax)*w*(1+.10*arch*depth-.22*extended*v*v)+roll;
  const dy=(j-ay)*h+arch*(i-.5)*curve*.7;
  return [dx*c-dy*s+f*bx,dx*s+dy*c+f*by,j*(1-.295*extended)];
}
// All attachments are expressed in the neutral 1352 x 1770 canvas. The frame of
// each joint comes from two actual Cubism landmarks, not screen coordinates.
export function createCast(model,regions,reactions,emit){
  const d=model.drawables,p=model.parameters,ci=model.canvasinfo,U=ci.PixelsPerUnit;
  const param=id=>p.values[p.ids.indexOf(id)];
  function pin(id,x,y,skinned=false){
    const i=d.ids.indexOf(id),tri=d.indices[i];
    let v=d.vertexPositions[i];
    const X=k=>ci.CanvasOriginX+v[k*2]*U,Y=k=>ci.CanvasOriginY-v[k*2+1]*U;
    for(let j=0;j<tri.length;j+=3){
      const a=tri[j],b=tri[j+1],c=tri[j+2];
      const det=(Y(b)-Y(c))*(X(a)-X(c))+(X(c)-X(b))*(Y(a)-Y(c));
      if(Math.abs(det)<1e-6)continue;
      const u=((Y(b)-Y(c))*(x-X(c))+(X(c)-X(b))*(y-Y(c)))/det;
      const w=((Y(c)-Y(a))*(x-X(c))+(X(a)-X(c))*(y-Y(c)))/det;
      if(Math.min(u,w,1-u-w)>=-1e-4)return ()=>{
        if(skinned)v=vertices(i);
        return [X,Y].map(f=>u*f(a)+w*f(b)+(1-u-w)*f(c));
      };
    }
    throw Error('未找到挂点 '+id);
  }
  function frame(a,b,x,y){
    return ()=>{
      const [l,t]=a(),[r,u]=b();
      const angle=Math.atan2(u-t,r-l),c=Math.cos(angle),s=Math.sin(angle);
      const draw=(name,px,py,width,alpha=1,rotation=0,ax=.5,ay=.5,height,bend)=>{
        if(alpha<.001)return;
        const rect=regions[name];
        if(!rect)throw Error('缺少补层 '+name);
        const h=height??Math.abs(width)*rect[3]/rect[2];
        if(['content','puffed','dizzy','shine','shyGhost','dozy','surprised','squint','gloom'].includes(name))width*=scene.turn;
        const X=l+(px-x)*c-(py-y)*s,Y=t+(py-y)*c+(px-x)*s;
        emit(rect,X,Y,width,h,angle+rotation,ax,ay,alpha,bend&&[bend[0]*c-bend[1]*s,bend[0]*s+bend[1]*c,...bend.slice(2)]);
      };
      draw.point=(px,py)=>[l+(px-x)*c-(py-y)*s,t+(py-y)*c+(px-x)*s];
      draw.local=(px,py)=>[x+(px-l)*c+(py-t)*s,y+(py-t)*c-(px-l)*s];
      return draw;
    };
  }
  const head=frame(pin('Eye_Normal',581,461),pin('Eye_Fixed',753,461),581,461);
  const shoulder=frame(pin('Maid_Dress',602,1010),pin('Maid_Dress',726,1010),602,1010);
  const waist=frame(pin('Maid_Dress',614,1140),pin('Maid_Dress',714,1140),614,1140);
  const spirit=pin('Ghost',1218,787);
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};

  // Fit a single rigid frame through the eye line. The neutral jaw, cheek
  // mark, mouth, brows, eye rims and lids share it at every pose. Keep Core
  // buffers untouched so pin sampling can never feed back into itself.
  const registered=d.ids.map((id,i)=>{
    const face=/^(Face_Base|Brow_[AB]|Eye_.*|Mouth|Cheek_Mark|Lid_.*)$/.test(id);
    if(!face&&!['Maid_Hair','Maid_Dress','Maid_CurlA','Maid_CurlB','Reaper_Hood','Reaper_Cape'].includes(id))return null;
    const v=d.vertexPositions[i];
    const points=[];
    for(let j=0;j<v.length;j+=2){
      const x=ci.CanvasOriginX+U*v[j],y=ci.CanvasOriginY-U*v[j+1];
      // Follow the inner hairline and chin, fading to the native cloth and hair deformation.
      const w=face?1:smooth((340-Math.abs(x-665))/125)*smooth((776-y)/113)*smooth((y-105)/130);
      if(w)points.push({x,y,j,w});
    }
    return points.length?{points,buffer:v.slice()}:null;
  });
  function registerFace(){
    const {point}=head();
    for(const [i,mesh] of registered.entries()){
      if(!mesh)continue;
      const {points,buffer}=mesh;
      buffer.set(d.vertexPositions[i]);
      for(const {x,y,j,w} of points){
        const [X,Y]=point(x,y);
        buffer[j]+=((X-ci.CanvasOriginX)/U-buffer[j])*w;
        buffer[j+1]+=((ci.CanvasOriginY-Y)/U-buffer[j+1])*w;
      }
    }
  }
  const vertices=i=>registered[i]?.buffer??d.vertexPositions[i];
  const mix=(x,y,t)=>x+(y-x)*t;
  const scene={layers:[],time:0,ghost:1,dx:0,dy:0,wide:0,arms:[]};
  // Viewer-relative elbows and wrists. All attachments use the same shoulder
  // frame, including fingers in front of a prop and sleeves behind it.
  function target(gesture,dir,bob,t){
    const left=dir<0;
    switch(gesture){
      case 'shy':return [664+dir*211,1155,664+dir*89,639+6*bob,'knuckles'];
      case 'palms':return [664+dir*205,1160,664+dir*153,690+6*bob,'palm'];
      case 'hug':return left?[411,1212,522,918+7*bob,'touch']:[912,1198,618,1070+7*bob,'touch'];
      case 'cat':return left?[419,1230,526,1041+7*bob,'touch']:[902,1220,695,1008+7*bob,'touch'];
      case 'grip':return left?[400,1264,315,1006+9*bob,'pinch']:[892,1242,707,900+6*bob,'knuckles'];
      case 'cuff':return left?[433,1260,348,977+4*bob,'palm']:null;
      case 'wave':return left?null:[898,1206,1015+64*Math.sin(t*6.6),752+9*bob,'palm'];
      case 'vow':return left?null:[914,1234,697,910+6*bob,'touch'];
      case 'book':return [664+dir*227,1357,664+dir*271,1150+5*bob,'touch'];
      case 'blade':return left?[413,1382,536,1351+6*bob,'holdLow']:[955,1322,940,988+6*bob,'holdHigh'];
    }
  }
  // Neutral garment coordinates. Both portraits are registered to the same anatomy.
  const bones=[-1,1].map(dir=>{
    const x=664+dir*166,y=951;
    return {dir,x,y,maid:pin('Maid_Dress',x,y,true),cape:pin('Reaper_Cape',x,y,true)};
  });
  // Couple the garment meshes to the clavicles. Motion falls off smoothly
  // toward the waist, neckline and far shoulder. Neither head nor eyes are
  // part of this field. Rebuild from fresh Core vertices on every update.
  const garments=d.ids.map((id,i)=>{
    if(!/^(Maid_Dress|Maid_Sleeves|Maid_Bow|Reaper_Cape|Reaper_Ties|Reaper_Hood)$/.test(id))return null;
    const v=d.vertexPositions[i],weights=[];
    if(!registered[i])registered[i]={points:[],buffer:v.slice()};
    for(let j=0;j<v.length;j+=2){
      const x=ci.CanvasOriginX+v[j]*U,y=ci.CanvasOriginY-v[j+1]*U;
      const shoulder=smooth((y-650)/257)*smooth((1510-y)/500);
      if(!shoulder)continue;
      const right=smooth((x-485)/358);
      const influence=shoulder*(.32+.68*smooth(Math.abs(x-664)/155));
      weights.push({j,l:(1-right)*influence/U,r:right*influence/U});
    }
    return weights;
  });
  function dress(drives){
    const [left,right]=drives;
    for(const [i,weights] of garments.entries()){
      if(!weights)continue;
      const v=registered[i].buffer;
      for(const {j,l,r} of weights){
        v[j]+=l*left.dx+r*right.dx;
        v[j+1]-=l*left.dy+r*right.dy;
      }
    }
  }
  function drive(bone,gesture,a,t){
    const dir=bone.dir,pose=target(gesture,dir,Math.sin(t*3.4),t);
    const u=pose?a+dir*.031*Math.sin(Math.PI*a):0;
    const arc=Math.sin(Math.PI*u);
    // A short preparation, then a lift. The free shoulder counterbalances.
    const spread=['wave','cuff','grip','blade'].includes(gesture);
    const height=pose?Math.max(0,Math.min(1,(1350-pose[3])/680)):0;
    const weight=u+.21*arc;
    const reach=pose?(pose[2]-bone.x)*.072*weight:0;
    const dx=reach+dir*(arc*22+(spread?9:-6)*u);
    const dy=pose?-(14+height*36)*weight+6*Math.sin(2*Math.PI*u)+
      (gesture==='wave'?5*u*Math.sin(t*6.6-.7):0):a*7;
    return {bone,pose,u,dx,dy};
  }
  const UPPER=336,FORE=398;
  // A unit direction on the forward hemisphere fixes each physical bone length.
  // The projected length changes only because part of the reach is in depth.
  function direction(dx,dy,length){
    const scale=Math.min(1,length*.994/Math.hypot(dx,dy));
    const x=dx*scale/length,y=dy*scale/length;
    return [x,y,Math.sqrt(Math.max(0,1-x*x-y*y))];
  }
  function solve(gesture,driver,body){
    const {bone,pose,u}=driver,{dir,x:rootX,y:rootY}=bone;
    const [ml,mt]=bone.maid(),[cl,ct]=bone.cape();
    const [sx,sy]=body.local((ml+cl)/2,(mt+ct)/2);
    const restX=664+dir*151,restY=1266;
    let [ex,ey,wx,wy,hand]=pose||[restX,restY,664+dir*77,1642,'knuckles'];
    ex-=driver.dx*.7;ey-=driver.dy*.7;
    wx-=driver.dx;wy-=driver.dy;
    // Bend the elbow toward a high wrist before attempting to stretch the sleeve.
    const reach=Math.hypot(wx-ex,wy-ey);
    if(reach>FORE*.965){
      const ratio=FORE*.965/reach;
      ex=mix(wx,ex,ratio);ey=mix(wy,ey,ratio);
    }
    const outside=['wave','cuff','book'].includes(gesture)||gesture==='grip'&&dir<0;
    const arc=Math.sin(Math.PI*u);
    const [ax,ay,az]=direction(mix(restX-rootX,ex-rootX,u)+dir*arc*(outside?36:101),
      mix(restY-rootY,ey-rootY,u)-arc*12,UPPER);
    const x=sx+ax*UPPER,y=sy+ay*UPPER;
    // Swing in depth through a controlled arc, retaining a readable elbow.
    // Unwrap the angle so a wave travels outwards and a hug travels inwards.
    const sign=outside?dir:-dir;
    const start=sign*Math.PI+dir*Math.atan2(74,376);
    let end=Math.atan2(wx-ex,ey-wy);
    if(end*sign<0&&Math.abs(end)>Math.PI*.65)end+=sign*2*Math.PI;
    const angle=mix(start,end,u);
    const startPitch=Math.asin(Math.hypot(74,376)/FORE);
    const endPitch=Math.asin(Math.min(.994,Math.hypot(wx-ex,wy-ey)/FORE));
    const midPitch=outside ? .61:.596;
    const pitch=mix(mix(startPitch,endPitch,u),midPitch,arc*arc);
    const length=FORE*Math.sin(pitch);
    const dx=Math.sin(angle)*length,dy=-Math.cos(angle)*length;
    return {dir,sx,sy,x,y,wx:x+dx,wy:y+dy,angle,length,hand,u,moving:!!pose,
      upperDepth:az*UPPER,foreDepth:FORE*Math.cos(pitch)};
  }
  function prepare(cue){
    registerFace();
    const {layers,time,action,elapsed}=cue;
    const name=layers[0]?.name,a=layers[0]?.amount||0;
    const {gesture,ghost}=reactions[name]||{};
    const reaper=param('ParamOutfit')>.5;
    const drives=bones.map(bone=>drive(bone,gesture,gesture?a:0,time));
    dress(drives);
    const body=shoulder();
    const arms=drives.map(driver=>solve(gesture,driver,body));
    Object.assign(scene,{layers,time,ghost:1,dx:0,dy:0,wide:0,arms,reaper,blink:0});
    const [gx,gy]=spirit();
    scene.turn=1;scene.gx=gx;
    const lead=smooth((elapsed-.16)/.48)*smooth((cue.length-elapsed)/.64);
    if(action==='Listen'){scene.dx=-84*lead;scene.dy=-48*lead}
    if(action==='Look'){scene.dx=param('ParamEyeBallX')*42*lead;scene.dy=-param('ParamEyeBallY')*52*lead}
    if(action==='Wink'){scene.dx=-48*lead;scene.dy=-74*lead;scene.blink=lead}
    if(!name)return scene;
    if(gesture==='blade')scene.wide=smooth(a/.70);
    let tx=gx,ty=gy;
    if(gesture==='hug'){tx=684;ty=803}
    if(gesture==='grip'){tx=198;ty=713}
    if(gesture==='cuff'){tx=185;ty=720}
    if(gesture==='blade'){tx=1370;ty=1100}
    if(ghost==='dozy'){tx=675;ty=113}
    if(ghost==='nervous')tx+=Math.sin(time*27)*12;
    if(ghost==='normal'&&gesture!=='blade'){tx-=60;ty-=86+25*Math.sin(time*4)}
    const f=a;
    scene.dx=(tx-gx)*f;
    scene.dy=(ty-gy)*f+(ghost==='dozy'?-95:['grip','cuff'].includes(gesture)?338:90)*Math.sin(Math.PI*f);
    if(!['normal','nervous'].includes(ghost)){
      // Turn in profile. The two silhouettes share one pivot during the exchange.
      scene.turn=1-.55*Math.sin(Math.PI*smooth((a-.105)/.38));
      scene.ghost=1-smooth((a-.275)/.04);
    }
    return scene;
  }
  function lining(){
    // The native sleeves leave cutouts in the base dress. Keep an opaque
    // lining behind the shoulder and apron throughout motion.
    const base=waist();
    if(scene.reaper)base('reaperLining',664,1368,480,1,0,.5,.5,840);
    else base('apron',666,997,605,1,0,.5,0,810);
  }
  function underlay(){
    if(!scene.arms.length||scene.reaper)return;
    waist()('apron',666,997,611,1,0,.5,0,810);
  }
  function upper(){
    const body=shoulder(),cloth=scene.reaper?'reaper':'maid';
    for(const r of scene.arms){
      const {x,y,sx,sy,dir}=r,len=Math.hypot(x-sx,y-sy);
      body(cloth+'Upper',sx,sy,-dir*(scene.reaper?190:158),1,Math.atan2(sx-x,y-sy),.5,.07,len/.815);
    }
  }
  function drawArms(body,gesture,a,ghost,name){
    const {arms,time:t,reaper,dx,dy}=scene;
    const bob=Math.sin(t*3.4),cloth=reaper?'reaper':'maid';
    const [gx,gy]=spirit(),floating=frame(()=>[gx+dx,gy+dy],()=>[gx+dx+1,gy+dy],0,0)();
    const visible=1-scene.ghost;
    function sleeve(r,b){
      const {wx,wy,dir,u,angle,length,x,y,sx,sy}=r;
      const width=mix(313,gesture==='grip'||gesture==='book'?229:255,smooth(u/.38));
      const k=1-smooth(u/.30);
      // An extended sleeve spans shoulder to wrist. As it folds the long
      // creases gather at the elbow, freeing the cuff to turn toward us.
      const bend=[k*(sx-x+(wx-x)*82/407),k*(sy-47-y+(wy-y)*82/407),k,
        dir*(Math.sin(Math.PI*u)*18+Math.sin(t*3.4+dir)*u*3),r.foreDepth/FORE];
      body(cloth+'Bell',wx,wy,-dir*width,b,angle,.5,35/524,length*524/407,bend);
    }
    const prop=gesture==='book'?smooth((a-.68)/.275):smooth((a-.38)/.34);
    if(gesture==='hug'||gesture==='grip'||gesture==='cuff'){
      const grip=gesture==='grip',hug=gesture==='hug';
      const rot=name==='Spin' ? .078*Math.sin(9*t):name==='Sulky' ? .026*Math.sin(26*t):
        name==='Pinch' ? .09*Math.sin(16*t):grip ? .11*bob:.034*bob;
      const w=hug?400:grip?292:307;
      const x=grip?arms[0].wx-17:hug?arms[0].wx+72:185;
      const y=grip?arms[0].wy-119:hug?arms[1].wy+65:720+14*bob;
      // Transfer the native ghost into the same moving coordinate frame.
      // The tail becomes the pivot as it reaches the fingers.
      const anchor=grip?[.953,.966]:hug?[.335,.975]:[.5,.4];
      const h=w*regions[ghost][3]/regions[ghost][2];
      const [px,py]=body.point(x,y);
      const f=smooth((a-.46)/.48);
      const {prior,blend=1}=scene.layers[0];
      const drawSpirit=(id,opacity)=>floating(id,mix((anchor[0]-.5)*w*scene.turn,px-gx-dx,f),
        mix((anchor[1]-.39)*h,py-gy-dy,f),w,opacity,rot,...anchor);
      if(prior)drawSpirit(reactions[prior].ghost,visible*(1-smooth((blend-.5)*2)));
      drawSpirit(ghost,visible*smooth(blend*2));
    }
    if(gesture==='cat')body('kitten',(arms[0].wx+arms[1].wx)/2-8,arms[1].wy-115,335,prop,-.08+.025*bob);
    if(gesture==='book'){
      const [left,right]=arms;
      const angle=Math.atan2(right.wy-left.wy,right.wx-left.wx);
      body('book',(left.wx+right.wx)/2,(left.wy+right.wy)/2-112,654,prop,angle+.011*bob);
    }
    if(gesture==='blade')scythe(body,a,false);

    // Far arm first. The near hand can close around the ghost or a book.
    for(const r of arms){
      const {wx,wy,angle,dir,u,hand}=r,b=1;
      const s=-dir,opening=smooth((u-.055)/.22);
      // At rest every gesture uses identical hands. The fingers uncurl inside
      // the bell; the alternate silhouette only emerges past the cuff.
      if(u<.12)body('knuckles',wx,wy,s*132,1,angle,.45,.58-.78*smooth(u/.12));
      const wave=gesture==='wave' ? .19*Math.sin(t*6.6-.45):0;
      const finger=(part,w,ax,ay,rot=0)=>{
        if(opening)body(part,wx,wy,w,b,angle+rot*u,ax,mix(-.14,ay,opening));
      };
      if(hand==='knuckles')finger(hand,s*141,.45,mix(.58,.89,smooth(u/.32)),s*.20);
      if(hand==='touch')finger(hand,s*115,.49,mix(.44,.77,smooth(u/.4)),-s*.23);
      if(hand==='palm')finger(hand,s*145,.56,mix(.32,.83,smooth(u/.4)),wave+s*.14);
      if(hand==='pinch')finger(hand,107,.65,mix(.46,.84,smooth(u/.4)),.24);
      sleeve(r,b);
      if(opening&&(hand==='holdHigh'||hand==='holdLow')){
        const high=hand==='holdHigh';
        body(hand,wx,wy,high?139:141,opening,angle*(1-u),high ? .61:.235,high ? .70:.49);
      }
    }
  }
  function scythe(body,a,behind){
    const [l,r]=scene.arms;
    // Measure both observed grips. Use their slope for the pole and blade.
    const high=[r.wx-13,r.wy-27],low=[l.wx+31,l.wy-4];
    const shaft=Math.atan2(high[0]-low[0],low[1]-high[1]);
    const alpha=smooth((a-.56)/.29);
    if(!behind){
      const span=Math.hypot(high[0]-low[0],high[1]-low[1]);
      body('pole',high[0],high[1],35,alpha,shaft,.5,300/(span+878),span+878);
      return;
    }
    const angle=shaft-.717,c=Math.cos(angle),s=Math.sin(angle);
    const bx=(950-1095)*1.05,by=(525-1168)*1.05;
    body('blade',high[0]+bx*c-by*s,high[1]+bx*s+by*c,1900*1.05,alpha,angle);
  }
  function behind(){
    const cue=scene.layers[0];
    if(cue&&reactions[cue.name].gesture==='blade')scythe(shoulder(),cue.amount,true);
  }
  function render(){
    const face=head(),body=shoulder(),[gx,gy]=spirit();
    const t=scene.time,sin=Math.sin;
    if(!scene.layers.length)drawArms(body,null,0,null,null);
    for(const {name,amount:a,prior,blend=1} of scene.layers){
      const {gesture,ghost,mouth}=reactions[name];
      const arrive=1-scene.ghost,lift=1-a,bob=sin(t*3.4);
      const accent=id=>a*((name===id?blend:0)+(prior===id?1-blend:0));
      const lips=(m,b)=>face(m,665,574,m==='smile'?90:77,a*b);
      if(prior)lips(reactions[prior].mouth,1-blend);
      lips(mouth,blend);
      if(name==='Dismay'){
        face('shade',669,406,360,.9*a);face('stress',846,305,80,a);
      }
      if(accent('Moved')){
        for(const side of [-1,1]){
          const f=(t*.77+(side>0 ? .5:0))%1;
          face('tear',665+side*(100+7*f),490+f*70,15,Math.sin(f*Math.PI)*accent('Moved'),-side*.13);
        }
      }
      drawArms(body,gesture,a,ghost,name);
      if(accent('Sulky'))face('anger',391,360+9*bob,97,accent('Sulky'),-.1);
      if(accent('Dream'))face('heart',885,500-14*bob,56,accent('Dream'),.18);
      if(name==='Butterfly'){
        const wing=.36+.64*Math.abs(sin(t*7.4));
        face('butterfly',667+lift*190,243-112*lift+5*bob,146*wing,arrive,-.09,.5,.5,95);
      }
      if(ghost==='dozy'){
        const [hx,hy]=face.point(678,112);
        const f=smooth((a-.4)/.6);
        const x=mix(gx+scene.dx,hx,f),y=mix(gy+scene.dy,hy,f);
        frame(()=>[x,y],()=>[x+1,y],0,0)()('dozy',0,0,235,arrive,.08+.04*bob,.5,.69);
        for(let i=0;i<2;i++){
          const f=(t*.55+.5*i)%1;
          face('zed',523-73*f,100-72*f,24+14*f,arrive*sin(f*Math.PI),-.27);
        }
      }
      const floating=frame(()=>[gx,gy],()=>[gx+1,gy],0,0)();
      const shy=ghost==='shyGhost'?blend:0,wasShy=prior&&reactions[prior].ghost==='shyGhost'?1-blend:0;
      if(ghost==='shine'||shy+wasShy>0){
        const shine=ghost==='shine',amount=shine?arrive:arrive*(shy+wasShy);
        floating(shine?'shine':'shyGhost',-a*(name==='Victory'?42:name==='Reach'?-17:20),-a*36+13*bob,shine?281:265,amount,.1*bob,.5,.4);
        if(!shine)floating('heart',name==='Reach'?67:-112,-163+11*bob,53,amount,-.25);
      }
      if(ghost==='shine'){
        for(let i=0;i<3;i++){
          const v=.5+.5*sin(5*t+2*i);
          floating('star',[-176,-61,85][i],[-86,-206,-166][i],26+25*v,arrive*(.45+.55*v),.22);
        }
        if(name==='Victory')for(const dir of [-1,1])face('star',666+dir*246,303+dir*29,53+11*bob,arrive,.1);
      }
      if(accent('Fluster')){
        const intensity=arrive*accent('Fluster');
        floating('surprised',-3,17*bob,262,intensity,.17*bob);
        face('alarm',933,319+14*bob,114,intensity,.14);
      }
      if(ghost==='nervous'){
        floating('tear',83+scene.dx,-62+scene.dy+17*bob,32,a,-.27);
        floating('stress',-46+scene.dx,-138+scene.dy,71,a);
        face('tear',823,470+12*bob,18,.75*a,.08);
      }
    }
  }
  return {prepare,render,lining,underlay,upper,vertices,behind};
}
