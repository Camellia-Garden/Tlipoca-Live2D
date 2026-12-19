// All attachments are expressed in the neutral 1352 x 1770 canvas. The frame of
// each joint comes from two actual Cubism landmarks, not screen coordinates.
export function createCast(model,regions,reactions,emit){
  const d=model.drawables,p=model.parameters,ci=model.canvasinfo,U=ci.PixelsPerUnit;
  const param=id=>p.values[p.ids.indexOf(id)];
  function pin(id,x,y){
    const i=d.ids.indexOf(id),v=d.vertexPositions[i],tri=d.indices[i];
    const X=k=>ci.CanvasOriginX+v[k*2]*U,Y=k=>ci.CanvasOriginY-v[k*2+1]*U;
    for(let j=0;j<tri.length;j+=3){
      const a=tri[j],b=tri[j+1],c=tri[j+2];
      const det=(Y(b)-Y(c))*(X(a)-X(c))+(X(c)-X(b))*(Y(a)-Y(c));
      if(Math.abs(det)<1e-6)continue;
      const u=((Y(b)-Y(c))*(x-X(c))+(X(c)-X(b))*(y-Y(c)))/det;
      const w=((Y(c)-Y(a))*(x-X(c))+(X(a)-X(c))*(y-Y(c)))/det;
      if(Math.min(u,w,1-u-w)>=-1e-4)return ()=>[X,Y].map(f=>u*f(a)+w*f(b)+(1-u-w)*f(c));
    }
    throw Error('未找到挂点 '+id);
  }
  function frame(a,b,x,y){
    return ()=>{
      const [l,t]=a(),[r,u]=b();
      const angle=Math.atan2(u-t,r-l),c=Math.cos(angle),s=Math.sin(angle);
      return (name,px,py,width,alpha=1,rotation=0,ax=.5,ay=.5,height)=>{
        if(alpha<.001)return;
        const rect=regions[name];
        if(!rect)throw Error('缺少补层 '+name);
        const h=height??Math.abs(width)*rect[3]/rect[2];
        const X=l+(px-x)*c-(py-y)*s,Y=t+(py-y)*c+(px-x)*s;
        emit(rect,X,Y,width,h,angle+rotation,ax,ay,alpha);
      };
    };
  }
  const head=frame(pin('Eye_Normal',581,461),pin('Eye_Fixed',753,461),581,461);
  const shoulder=frame(pin('Maid_Bow',606,757),pin('Maid_Bow',725,757),606,757);
  const waist=frame(pin('Maid_Dress',614,1140),pin('Maid_Dress',714,1140),614,1140);
  const spirit=pin('Ghost',1218,787);
  const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};

  const scene={layers:[],time:0,ghost:1,dx:0,dy:0,wide:0};
  function prepare(cue){
    const {layers,time}=cue;
    Object.assign(scene,{layers,time,ghost:1,dx:0,dy:0,wide:0});
    const [gx,gy]=spirit();
    const {action,elapsed}=cue;
    const lead=smooth((elapsed-.16)/.48)*smooth((cue.length-elapsed)/.64);
    if(action==='Listen'){scene.dx=-84*lead;scene.dy=-48*lead}
    if(action==='Look'){scene.dx=param('ParamEyeBallX')*42*lead;scene.dy=-param('ParamEyeBallY')*52*lead}
    if(action==='Wink'){scene.dx=-48*lead;scene.dy=-74*lead;scene.blink=lead}
    else scene.blink=0;
    for(const {name,amount:a} of layers){
      const {gesture,ghost}=reactions[name];
      if(gesture==='blade')scene.wide+=smooth(a/.72);
      let tx=gx,ty=gy;
      if(gesture==='hug'){tx=612;ty=760}
      if(gesture==='grip'){tx=220;ty=740}
      if(gesture==='cuff'){tx=185;ty=675}
      if(gesture==='blade'){tx=1370;ty=1100}
      if(ghost==='dozy'){tx=675;ty=113}
      if(ghost==='nervous')tx+=Math.sin(time*27)*12;
      if(ghost==='normal'&&gesture!=='blade'){tx-=60;ty-=86+25*Math.sin(time*4)}
      const f=smooth(a/.71);
      scene.dx+=(tx-gx)*f;scene.dy+=(ty-gy)*f+(ghost==='dozy'?-95:gesture==='grip'?150:42)*Math.sin(Math.PI*f);
      if(!['normal','nervous'].includes(ghost))scene.ghost*=1-smooth((a-.65)/.135);
    }
    return scene;
  }
  function render(){
    const face=head(),body=shoulder(),base=waist(),[gx,gy]=spirit();
    const t=scene.time,sin=Math.sin;
    for(const {name,amount:a} of scene.layers){
      const {gesture,ghost,mouth}=reactions[name];
      const arrive=smooth((a-.60)/.16),lift=1-a,bob=sin(t*3.4);
      const arms=smooth((a-.32)/.24),drop=lift*lift*539+lift*120;
      const chest=param('ParamOutfit')===0;
      if(gesture&&chest)base('apron',662,998,611,arms,0,.5,0,792);
      // Connect the elbow to the shoulder even when a raised hand crosses the body.
      const sleeve=(side,x,y)=>{
        const sx=side<0?516:802,sy=1014;
        const dy=y+drop-sy;
        if(dy>0)body('upper',sx,sy,160,arms,Math.atan2(sx-x,dy),.5,0,Math.hypot(x-sx,dy)+38);
      };
      if(gesture==='hug'){sleeve(-1,390,1212);sleeve(1,841,1180)}
      if(gesture==='grip'){sleeve(-1,369,1244);sleeve(1,882,1108)}
      if(gesture==='book'){
        sleeve(-1,430,1254);sleeve(1,893,1254);
        body('book',662,1082+drop,655,arms,.018*bob);
        for(const dir of [-1,1]){
          const x=662+dir*285;
          body('palm',x,1102+drop,-dir*137,arms,dir*.41);
          body('ruff',x-dir*16,1202+drop,158,arms,dir*.22);
          body(dir<0?'cuffL':'cuffR',x-dir*46,1295+drop,185,arms,dir*.45,.5,.4,316);
        }
      }
      if(gesture==='cat'){sleeve(-1,474,1151);sleeve(1,833,1198)}
      if(gesture==='blade'){sleeve(-1,460,1374);sleeve(1,950,1222)}
      if(gesture==='vow'||gesture==='wave'||gesture==='cuff'){
        const dir=gesture==='cuff'?1:-1;
        if(chest)body('loose',dir<0?506:810,1017,-dir*363,arms,0,.34,0,701);
        sleeve(-dir,dir<0?854:459,1148);
      }
      const cheek=param('ParamCheek');
      for(const side of [-1,1])face('pink',663+side*96,520+side*4,104,cheek*a);
      face(mouth,665,574,mouth==='smile'?90:77,a);
      if(name==='Dismay'){
        face('shade',669,406,360,.9*a);face('stress',846,305,80,a);
      }
      if(name==='Moved'){
        for(const side of [-1,1]){
          const f=(t*.77+(side>0 ? .5:0))%1;
          face('tear',665+side*(100+7*f),490+f*70,15,Math.sin(f*Math.PI)*a,-side*.13);
        }
      }
      if(gesture==='hug'){
        const x=622+lift*128,y=559+drop+6*bob;
        const angle=name==='Spin' ? .078*sin(9*t):name==='Sulky' ? .026*sin(26*t):.024*bob;
        body('cradle',x-310,y+237,615,arms,0,0,0);
        // The tail sits in the crook of the sleeve. Rock about that contact point.
        body(ghost,x-27,y+565,ghost==='puffed'?411:404,arrive,angle,.33,.975);
        if(name==='Sulky')face('anger',391,360+9*bob,97,arrive,-.1);
        if(name==='Dream')face('heart',885,500-14*bob,56,arrive,.18);
      }
      if(gesture==='grip'){
        const x=339,y=885+drop+8*bob;
        body('grip',x,y,289,arms,.02,.32,.05);
        body(ghost,x,y+9,ghost==='squint'?300:315,arrive,(name==='Pinch' ? .11*sin(16*t):.14*bob),.956,.975);
        body('chest',775,1146+drop,378,arms,.09,.57,.85);
      }
      if(gesture==='cuff'){
        body('emptyCuff',408,952+drop,295,arms,.19+.045*bob);
        body('gloom',192+lift*108,696+21*bob,317,arrive,.05*bob);
      }
      if(gesture==='cat')body('kitten',619,951+drop,568,arms,-.07+.035*bob);
      if(gesture==='vow')body('cross',738,1016+drop,505,arms,-.13+.04*bob);
      if(gesture==='shy'||gesture==='palms'){
        const high=gesture==='shy';
        const y=(high?545:660)+drop+5*bob;
        for(const dir of [-1,1]){
          const x=664+dir*(high?10:119);
          if(high){
            body(dir<0?'shyL':'shyR',x,y,303,arms,dir*(-.055-.24*lift),dir<0 ? .87:.1,0,685);
          }else{
            body('palm',x,y-183,-dir*143,arms,dir*.07,.48,0);
            body('ruff',x+dir*21,y+91,226,arms,-dir*.18,.5,.5,171);
            body('ruff',x+dir*21,y+55,216,arms,-dir*.18);
            body(dir<0?'cuffL':'cuffR',x+dir*31,y+27,282,arms,-dir*.10,.5,0,578);
          }
        }
      }
      if(gesture==='wave'){
        const swing=.31+.12*sin(t*6.6);
        const hand=(part,y,w,h,ax=.5)=>body(part,881-y*sin(swing),1192+drop+y*Math.cos(swing),w,arms,swing,ax,.5,h);
        hand('palm',-593,-164,268);
        hand('ruff',-473,218,160);
        hand('cuffR',-251,272,547);
      }
      if(gesture==='blade'){
        const s=1.05,angle=-.14*lift+.012*bob,c=Math.cos(angle),r=Math.sin(angle);
        const prop=(part,x,y,w,h,rot=0)=>{
          const dx=x-962,dy=y-1290;
          body(part,790+s*(dx*c-dy*r),1080+drop+s*(dx*r+dy*c),w*s,arms,angle+rot,.5,.5,h*s);
        };
        prop('pole',832,1461,33,1330,.717);
        prop('blade',950,525,1900,1050);
        prop('upperGrip',1074,1339,270,478);
        prop('lowerGrip',662,1611,337,282);
      }
      if(name==='Butterfly'){
        const wing=.36+.64*Math.abs(sin(t*7.4));
        face('butterfly',667+lift*190,243-112*lift+5*bob,146*wing,arrive,-.09,.5,.5,95);
      }
      if(ghost==='dozy'){
        face('dozy',678+lift*138,112-20*lift,235,arrive,.08+.04*bob,.5,.69);
        for(let i=0;i<2;i++){
          const f=(t*.55+.5*i)%1;
          face('zed',523-73*f,100-72*f,24+14*f,arrive*sin(f*Math.PI),-.27);
        }
      }
      const floating=frame(()=>[gx,gy],()=>[gx+1,gy],0,0)();
      if(['shine','shyGhost'].includes(ghost)){
        floating(ghost,-a*(name==='Victory'?42:name==='Reach'?-17:20),-a*36+13*bob,ghost==='shine'?281:265,arrive,.1*bob,.5,.4);
        if(ghost==='shyGhost')floating('heart',name==='Reach'?67:-112,-163+11*bob,53,arrive,-.25);
      }
      if(ghost==='shine'){
        for(let i=0;i<3;i++){
          const v=.5+.5*sin(5*t+2*i);
          floating('star',[-176,-61,85][i],[-86,-206,-166][i],26+25*v,arrive*(.45+.55*v),.22);
        }
        if(name==='Victory')for(const dir of [-1,1])face('star',666+dir*246,303+dir*29,53+11*bob,arrive,.1);
      }
      if(name==='Fluster'){
        floating('surprised',-3,17*bob,262,arrive,.17*bob);
        face('alarm',933,319+14*bob,114,arrive,.14);
      }
      if(ghost==='nervous'){
        floating('tear',83+scene.dx,-62+scene.dy+17*bob,32,a,-.27);
        floating('stress',-46+scene.dx,-138+scene.dy,71,a);
        face('tear',823,470+12*bob,18,.75*a,.08);
      }
    }
  }
  return {prepare,render};
}
