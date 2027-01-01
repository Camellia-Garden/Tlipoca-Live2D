/** Bake sparse Cubism linear segments. Actions leave the breathing and companion tracks free. */
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../production/model/export');
const file=path.join(dir,'Tlipoca.model3.json');
const setting=JSON.parse(fs.readFileSync(file));
const motions=setting.FileReferences.Motions={};
fs.mkdirSync(path.join(dir,'motions'),{recursive:true});
const TAU=Math.PI*2;
const smooth=x=>x*x*(3-2*x);
const ease=x=>smooth(Math.max(0,Math.min(1,x)));
function shape(...keys){
  return t=>{
    for(let i=1;i<keys.length;i++){
      const [a,v]=keys[i-1],[b,w]=keys[i];
      if(t<=b)return v+(w-v)*ease((t-a)/(b-a));
    }
    return keys.at(-1)[1];
  };
}
function pulse(t,start,down,hold,up){
  t-=start;
  return ease(t/down)*(1-ease((t-down-hold)/up));
}
function blink(...events){
  return t=>1-Math.max(0,...events.map(([start,down=.085,hold=.06,up=.125])=>pulse(t,start,down,hold,up)));
}
const keys={form:'ParamMouthForm',mouth:'ParamMouthOpenY',breath:'ParamBreath',tilt:'ParamAngleZ',lean:'ParamBodyAngleZ',nod:'ParamAngleY',
  left:'ParamEyeLOpen',right:'ParamEyeROpen',ghost:'ParamGhostFloat',x:'ParamEyeBallX',y:'ParamEyeBallY'};
const fps=60;
// Ramer-Douglas-Peucker with vertical error, preserving exact starts, stops and holds.
function simplify(values,epsilon){
  const out=[0];
  function visit(i,j){
    let max=epsilon,best=0;
    for(let k=i+1;k<j;k++){
      const delta=Math.abs(values[k]-values[i]-(values[j]-values[i])*(k-i)/(j-i));
      if(delta>max){max=delta;best=k}
    }
    if(best){visit(i,best);out.push(best);visit(best,j)}
  }
  visit(0,values.length-1);out.push(values.length-1);return out;
}
const round=x=>Number(x.toFixed(6));
function write(name,duration,tracks,loop=false){
  let points=0;
  const curves=Object.entries(tracks).map(([key,fn])=>{
    const values=Array.from({length:Math.round(fps*duration)+1},(_,i)=>fn(i/fps));
    if(!values.every(Number.isFinite)||!keys[key])throw Error(name+' / '+key);
    if(loop&&Math.abs(values[0]-values.at(-1))>1e-6)throw Error('Loop mismatch '+key);
    const selected=simplify(values,['nod','tilt','lean'].includes(key) ? .018 : .001);
    const Segments=[0,round(values[0])];
    for(const i of selected.slice(1))Segments.push(0,round(i/fps),round(values[i]));
    points+=selected.length;
    return {Target:'Parameter',Id:keys[key],Segments};
  });
  const motion={Version:3,Meta:{Duration:duration,Fps:fps,Loop:loop,AreBeziersRestricted:true,
    CurveCount:curves.length,TotalSegmentCount:points-curves.length,TotalPointCount:points,UserDataCount:0,UserDataSize:0},Curves:curves};
  const File='motions/'+name+'.motion3.json';
  fs.writeFileSync(path.join(dir,File),JSON.stringify(motion)+'\n');
  motions[name]=[{File,FadeInTime:loop ? .35 : .18,FadeOutTime:loop ? .35 : .32}];
}
const breathe=[0,4.2,8.9,13.35,18.45,22.55,27.3,32];
const air=[.97,.88,1,.93,.89,.98,.92];
function breath(t){
  const i=Math.max(0,breathe.findIndex(v=>v>=t)-1);
  const u=(t-breathe[i])/(breathe[i+1]-breathe[i]);
  // The inhale is shorter than the release. A cosine also gives both
  // the upper and lower turning points zero speed across the loop seam.
  const split=.42+.012*Math.sin(i*2.1);
  return air[i]*(.5-.5*Math.cos(Math.PI*(u<split?u/split:(1-u)/(1-split))));
}
const idleBlink=blink([2.12],[5.83,.10,.09,.16],[9.35],[9.73,.072,.04,.105],
  [13.78,.12,.18,.2],[17.15],[21.84,.09,.07,.15],[25.57,.115,.065,.16],[29.85]);
const idle={
  breath,ghost:t=>.50-.403*Math.cos(TAU*t/3.2)-.086*Math.cos(TAU*t/8),
  tilt:t=>4.2*Math.sin(TAU*t/16)+2.2*Math.sin(TAU*t*5/32),
  lean:t=>1.4*Math.sin(TAU*t*3/32)+.43*Math.sin(TAU*t/8),
  nod:t=>2.55*Math.sin(TAU*t*5/32)-1.55*Math.sin(TAU*t/8),
  left:idleBlink,right:idleBlink,
  x:shape([0,0],[4,0],[4.22,.31],[5.71,.31],[6.12,0],[11.34,0],[11.57,-.46],[13.74,-.46],[14.07,0],[20.3,0],[20.52,.56],[21.7,.56],[22.07,.06],[22.91,0],[32,0]),
  y:shape([0,0],[4,0],[4.22,-.17],[5.71,-.17],[6,0],[11.34,0],[11.57,.22],[13.74,.22],[14.07,0],[20.3,0],[20.52,-.09],[21.7,-.09],[22.07,0],[32,0])
};
write('Idle',32,idle,true);
// Extend the listening and looking beats while keeping blinks and saccades short.
const listen=blink([.33],[3.54],[5.72,.095,.11,.17]);
write('Listen',7.4,{
  tilt:shape([0,0],[.37,-3],[1.34,26],[1.82,23],[3.52,22],[4.41,26],[5.63,24],[6.15,18],[7.22,-1],[7.4,0]),
  lean:shape([0,0],[.58,0],[1.58,6.4],[3.72,5.7],[5.64,6.4],[7.4,0]),
  nod:shape([0,0],[1.1,6],[2.1,4],[3.77,-1],[4.8,4],[5.98,-6],[7.4,0]),
  x:shape([0,0],[.3,-.75],[2.67,-.75],[2.93,-.25],[4.14,-.25],[4.5,-.62],[5.64,-.62],[6.11,0],[7.4,0]),
  y:shape([0,0],[.4,.32],[3.59,.32],[3.87,.12],[5.4,.12],[6,-.14],[7.4,0]),left:listen,right:listen
});
const look=blink([3.48],[8.33,.105,.115,.18]);
write('Look',10,{
  x:shape([0,0],[.23,.94],[3.4,.94],[3.81,-.87],[7.66,-.87],[8.01,-.41],[8.35,-.41],[8.8,0],[10,0]),
  y:shape([0,0],[.26,-.17],[3.4,-.17],[3.76,.3],[5.7,.3],[6.06,.05],[7.57,.05],[8.08,-.63],[8.32,-.63],[9.02,0],[10,0]),
  tilt:shape([0,0],[.18,0],[1,-16],[3.46,-15],[4.62,17],[7.62,16],[8.77,4],[10,0]),
  lean:shape([0,0],[.28,0],[1.26,-7.4],[3.58,-7.4],[5.1,7.5],[7.79,7.5],[9.48,-.35],[10,0]),
  nod:shape([0,0],[.9,-3],[3.59,-4],[4.48,8],[7.5,7],[8.47,-14],[10,0]),left:look,right:look
});
write('Wink',5.8,{
  right:blink([.55,.10,.50,.17],[5.05]),left:blink([5.05]),
  tilt:shape([0,0],[.92,6],[2.1,5],[3.55,8],[5.38,-1],[5.8,0]),
  lean:shape([0,0],[1.23,3.9],[4.2,3.9],[5.8,0]),
  nod:shape([0,0],[.69,-7],[1.55,5],[4.4,2],[5.8,0]),
  x:shape([0,0],[1.4,0],[1.73,.42],[3.82,.42],[4.14,0],[5.8,0]),y:()=>0
});
// Mouth drawing, upper lash drop and slope (inner corner positive), iris shadow.
// The kitten portrait (3499) alone has upward curved closed eyes and a smile.
const expression={
  Shy:['quiver',7,-7,.06], Happy:['smile',0,0,0], Vow:['hush',3,-3,0],
  Grab:['uneasy',5,-6,.09], Pat:['hush',1,-2,0], Dismay:['sigh',6,0,.2],
  Cuddle:['hush',4,-2,.04], Spin:['tiny',1,0,0], Sulky:['pout',9,6,1],
  Amazed:['breath',-5,0,0], Reap:['still',0,0,0], Butterfly:['tiny',-3,-2,0],
  Nervous:['uneasy',2,-8,0], Victory:['hush',-1,-1,0], Sleep:['tiny',0,0,0],
  Dream:['hush',6,1,.08], Moved:['quiver',1,-8,0], Fluster:['gasp',-4,-4,0],
  Reach:['still',-1,0,0]
};
// id, label, ghost, gesture, tilt, lean, pitch, gaze x/y, seconds
const pairs=[
 ['Shy','害羞','shyGhost','pinch',-12,-4,-8,.91,-.23,8.2],
 ['Happy','抱黑猫','adoring','cat',20,3,-7,-.86,-.53,15],
 ['Vow','抚胸','pledge','vow',9,3,4,-.55,.18,7.6],
 ['Grab','提尾巴','surprised','grip',-13,-4,2,-.85,-.12,8.4],
 ['Pat','摸摸头','content','pat',-9,4,-5,.95,-.42,8.8],
 ['Dismay','无语','gloom','cuff',7,1,-8,-.73,-.52,9.2],
 ['Cuddle','抱紧','content','hug',7,2,-6,-.25,-.65,10],
 ['Spin','晕乎乎','dizzy','hug',-17,-4,0,.48,-.6,8.8],
 ['Sulky','气鼓鼓','puffed','hug',18,4,-8,-.45,-.32,8.6],
 ['Amazed','星星眼','shine','',-6,-2,4,.67,.52,7.4],
 ['Reap','执镰','fright','blade',-6,4,-3,.06,.04,13.6],
 ['Butterfly','指尖蝶','shine','perch',10,-3,4,-.94,-.18,9.8],
 ['Nervous','紧张','nervous','',6,2,-3,.6,.05,7.6],
 ['Victory','得意','proud','',-5,-2,5,.12,.12,8],
 ['Sleep','打盹','dozy','',20,4,-13,0,-.6,12],
 ['Dream','贴贴','content','hug',-11,-3,-7,0,-.6,11],
 ['Moved','泪汪汪','teary','wipe',-5,1,-6,-.38,-.36,9.6],
 ['Fluster','慌张','surprised','catch',8,2,-9,.15,-.76,8.6],
 ['Reach','招手','shyGhost','wave',-6,-2,1,.52,.33,8.4]
];
const reactions={};
// Hands anticipate the lighter gestures and take longer to settle with a prop.
const pacing={wipe:[1.81,1.72],perch:[1.73,1.61],catch:[1.52,1.73],pat:[1.83,1.74],cat:[5.4,4.74],vow:[1.39,1.47],grip:[1.83,1.69],pinch:[1.76,1.65],
  cuff:[1.59,1.52],hug:[1.66,1.62],blade:[4.4,2.54],
  wave:[1.41,1.48]};
for(const [name,label,ghost,gesture,tilt,lean,pitch,x,y,duration] of pairs){
  if(!Number.isFinite(duration))throw Error('Invalid pairing '+name);
  const [mouth,drop,slope,shadow]=expression[name];
  const quick=['Grab','Fluster','Amazed','Nervous','Sulky'].includes(name);
  const slow=['Sleep','Dream'].includes(name);
  const onset=quick ? .78:slow?1.72:1.12,release=slow?1.4:1.08;
  const envelope=t=>ease((t-.12)/(onset-.12))*ease((duration-t)/release);
  const hold=t=>ease((t-.3)/onset)*ease((duration-t)/release);
  const wobble=t=>Math.sin((t-onset)*TAU/(name==='Spin'?1.12:2.9))*hold(t);
  const focus=t=>ease(t/(onset*.64))*ease((duration-t)/.7);
  const eyes=name==='Sleep'?blink([1.19,.19,duration-2.39,.22]):
    name==='Happy'?blink([4.52,.24,duration-9.26,.24]):
    name==='Moved'?blink([2.89,.13,.17,.19],[5.7,.14,.25,.17]):
    blink([Math.round(duration*.64*fps)/fps,.09,.065,.14]);
  const glance=t=>pulse(t,duration*.64,.34,duration*.12,.42);
  const opening=({tiny:.15,gasp:.23,breath:.23,sigh:.05})[mouth]||0;
  const form=({smile:.48,uneasy:-.17,quiver:-.19,pout:-.25,firm:-.09})[mouth]||0;
  // The gaze leads the prop. The eyebrow and head follow after it moves.
  const follow={
    Happy:t=>[1.42*pulse(t,.12,.56,2.51,1.03),-.42*pulse(t,.11,.6,2.32,1.32)],
    Victory:t=>[.51*pulse(t,1.49,.61,.82,.59),.18*pulse(t,.41,.68,1.12,.81)],
    Pat:t=>[0,-.24*(pulse(t,2.06,.52,.18,.6)+pulse(t,3.55,.57,.2,.68)+pulse(t,5.26,.48,.19,.65))],
    Butterfly:t=>[.42*pulse(t,4.6,.58,.1,.91),.96*(pulse(t,.2,.75,.27,1.08)+pulse(t,4.46,.62,.34,.84)+pulse(t,7,.97,.5,.82))],
    Moved:t=>[.37*pulse(t,3.2,.52,.3,1),-.32*pulse(t,2.6,.52,.2,.7)],
    Fluster:t=>[.8*pulse(t,0,.32,.18,.8),.75*pulse(t,0,.35,.06,.81)+.56*pulse(t,2.35,.43,.07,.65)],
    Grab:t=>[0,.66*pulse(t,1.84,.94,.38,1.33)],
    Reap:t=>[.56*pulse(t,.4,.6,1.8,.75)-.38*pulse(t,4.58,.51,1.32,.65),
      -.26*pulse(t,.38,.51,1.96,.64)+.25*pulse(t,4.58,.44,1.02,.8)]
  }[name]||(()=>[0,0]);
  write(name,duration,{
    tilt:t=>tilt*envelope(t)+(name==='Reap'?6.5*pulse(t,.3,.72,1.29,.77)-6.2*pulse(t,2.83,.76,.39,1.04)+4.1*pulse(t,5.21,1.03,.55,1.67):0)+(name==='Spin'?3.3:slow ? .9:1.2)*wobble(t),
    lean:t=>lean*hold(t)+.8*wobble(t)+(name==='Reap'?
      -4.6*pulse(t,.22,.82,1.33,.84)+6*pulse(t,2.83,.68,.3,.82)
      -6.6*pulse(t,4.96,1.29,.45,1.62)+2.3*pulse(t,8.33,1.17,.2,1.38):0),
    nod:t=>pitch*envelope(t)+6*follow(Math.max(0,t-.18))[1]*envelope(t)+(quick?1.65:1.1)*wobble(t),
    x:t=>follow(t)[0]*focus(t)+x*(focus(t)-.32*glance(t))-(name==='Shy'?1.42*pulse(t,3.32,.29,1.12,.47):0)+(name==='Nervous' ? .105*Math.sin(4.8*t)*hold(t):0),
    y:t=>(y+follow(t)[1])*focus(t)-(name==='Shy'?.52*pulse(t,3.08,.36,1.27,.52):0),left:eyes,right:eyes,
    form:t=>form*envelope(t),mouth:t=>opening*envelope(t)
  });
  const [rise,fall]=pacing[gesture]||[onset,release];
  // Keep the four hugs in one transition family even when lifting to the lips.
  const cover=name==='Sulky'||name==='Dream';
  const arm=cover?'shelter':name==='Shy'?'bashful':gesture;
  const detail={Reap:'stow',Pat:'stroke',Butterfly:'offer',Moved:'dab',Fluster:'cradle',Grab:'raise'}[name];
  reactions[name]={label,mouth,drop,slope,shadow,ghost,gesture,arm,detail,
    onset:cover?1.96:Math.max(onset,rise),release:cover?1.84:fall};
}
const castDir=path.resolve(dir,'../ensemble');
fs.mkdirSync(castDir,{recursive:true});
fs.writeFileSync(path.join(castDir,'reactions.json'),JSON.stringify(reactions,null,2)+'\n');
setting.Groups=[{Target:'Parameter',Name:'EyeBlink',Ids:[keys.left,keys.right]}];
// The Editor places newly imported PSD groups under a generated unmatched-layers folder.
const displayPath=path.join(dir,setting.FileReferences.DisplayInfo);
const display=JSON.parse(fs.readFileSync(displayPath));
for(const part of display.Parts){
  if(part.Name==='Tlipoca_v02.psd(未找到对应图层)')part.Name='眼睑补层';
}
fs.writeFileSync(displayPath,JSON.stringify(display,null,'\t')+'\n');
fs.writeFileSync(file,JSON.stringify(setting,null,2)+'\n');
console.log('Motion groups',Object.keys(motions));
