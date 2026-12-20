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
const air=[.91,.79,.98,.88,.83,.94,.85];
function breath(t){
  const i=Math.max(0,breathe.findIndex(v=>v>=t)-1);
  const u=(t-breathe[i])/(breathe[i+1]-breathe[i]);
  return air[i]*(u<.415?ease(u/.415):1-ease((u-.415)/.585));
}
const idleBlink=blink([2.12],[5.83,.10,.09,.16],[9.35],[9.73,.072,.04,.105],
  [13.78,.12,.18,.2],[17.15],[21.84,.09,.07,.15],[25.57,.115,.065,.16],[29.85]);
const idle={
  breath,ghost:t=>.50-.403*Math.cos(TAU*t/3.2)-.086*Math.cos(TAU*t/8),
  tilt:t=>5.1*Math.sin(TAU*t/16)+2.9*Math.sin(TAU*t*5/32),
  lean:t=>1.62*Math.sin(TAU*t*3/32)+.56*Math.sin(TAU*t/8),
  nod:t=>3.5*Math.sin(TAU*t*5/32)-2*Math.sin(TAU*t/8),
  left:idleBlink,right:idleBlink,
  x:shape([0,0],[4,0],[4.22,.31],[5.71,.31],[6.12,0],[11.34,0],[11.57,-.46],[13.74,-.46],[14.07,0],[20.3,0],[20.52,.56],[21.7,.56],[22.07,.06],[22.91,0],[32,0]),
  y:shape([0,0],[4,0],[4.22,-.17],[5.71,-.17],[6,0],[11.34,0],[11.57,.22],[13.74,.22],[14.07,0],[20.3,0],[20.52,-.09],[21.7,-.09],[22.07,0],[32,0])
};
write('Idle',32,idle,true);
const listen=blink([.33],[2.92,.095,.11,.17]);
write('Listen',4.6,{
  tilt:shape([0,0],[.37,-3],[1.34,26],[1.82,23],[2.83,24],[3.35,18],[4.42,-1],[4.6,0]),
  lean:shape([0,0],[.58,0],[1.58,6.4],[2.84,6.4],[4.6,0]),
  nod:shape([0,0],[1.1,6],[2.1,4],[3.18,-6],[4.6,0]),
  x:shape([0,0],[.3,-.75],[1.67,-.75],[1.93,-.25],[2.84,-.25],[3.31,0],[4.6,0]),
  y:shape([0,0],[.4,.32],[2.6,.32],[3.2,-.14],[4.6,0]),left:listen,right:listen
});
const look=blink([1.98],[4.83,.105,.115,.18]);
write('Look',6.5,{
  x:shape([0,0],[.23,.94],[1.9,.94],[2.31,-.87],[4.16,-.87],[4.51,-.41],[4.85,-.41],[5.3,0],[6.5,0]),
  y:shape([0,0],[.26,-.17],[1.9,-.17],[2.26,.3],[4.07,.3],[4.58,-.63],[4.82,-.63],[5.52,0],[6.5,0]),
  tilt:shape([0,0],[.18,0],[1,-16],[1.96,-15],[3.12,17],[4.12,16],[5.27,4],[6.5,0]),
  lean:shape([0,0],[.28,0],[1.26,-7.4],[2.08,-7.4],[3.6,7.5],[4.29,7.5],[5.98,-.35],[6.5,0]),
  nod:shape([0,0],[.9,-3],[2.09,-4],[2.98,8],[4,7],[4.97,-14],[6.5,0]),left:look,right:look
});
write('Wink',3.4,{
  right:blink([.54,.105,1.13,.19],[2.65]),left:blink([2.65]),
  tilt:shape([0,0],[.92,19],[1.7,18],[2.98,-1],[3.4,0]),
  lean:shape([0,0],[1.23,3.9],[1.8,3.9],[3.4,0]),
  nod:shape([0,0],[.69,-7],[1.55,5],[3.4,0]),x:()=>0,y:()=>0
});
// Portrait pairings. Tone is carried both by the face and by the companion's timing.
// id, label, mouth, ghost, gesture, tilt, lean, pitch, gaze x/y, seconds
const pairs=[
 ['Shy','害羞','worry','shyGhost','shy',-11,-3,-8,-.53,-.32,4.6],
 ['Happy','抱黑猫','smile','normal','cat',13,3,5,0,-.1,5.4],
 ['Vow','抚胸','tiny','normal','vow',9,3,4,-.55,.18,4.4],
 ['Grab','提尾巴','worry','surprised','grip',-13,-4,2,-.85,-.12,4.8],
 ['Pinch','捏尾巴','pout','squint','grip',-8,-3,-4,-.86,-.18,4.6],
 ['Dismay','无语','tiny','gloom','cuff',7,1,-8,-.73,-.52,5.2],
 ['Cuddle','抱紧','smile','content','hug',15,4,-8,-.25,-.65,5.6],
 ['Spin','晕乎乎','tiny','dizzy','hug',-17,-4,0,.48,-.6,5.2],
 ['Sulky','气鼓鼓','pout','puffed','hug',-9,-3,-6,-.7,-.31,4.8],
 ['Amazed','星星眼','round','shine','',-15,-5,9,.67,.52,4.2],
 ['Reap','执镰','tiny','normal','blade',8,4,6,.3,-.1,6],
 ['Butterfly','捧脸','round','shine','palms',-5,1,12,.05,.93,5.8],
 ['Nervous','紧张','worry','nervous','',6,2,-3,.6,.05,4.2],
 ['Victory','得意','smile','shine','',-16,-5,9,-.15,.41,4.6],
 ['Sleep','打盹','tiny','dozy','',20,4,-13,0,-.6,7],
 ['Dream','贴贴','smile','content','hug',-19,-4,-9,0,-.6,6.4],
 ['Moved','喜极而泣','laugh','shyGhost','shy',8,3,8,0,.16,5.8],
 ['Read','读书','tiny','dozy','book',-7,-2,-11,-.28,-.81,6.8],
 ['Fluster','慌张','worry','surprised','shy',12,2,-4,.74,.31,4.4],
 ['Reach','招手','smile','shyGhost','wave',-14,-4,6,.52,.33,4.8]
];
const reactions={};
// Hands anticipate the lighter gestures and take longer to settle with a prop.
const pacing={shy:[1.48,1.42],cat:[1.66,1.58],vow:[1.39,1.47],grip:[1.83,1.69],
  cuff:[1.59,1.52],hug:[1.66,1.62],blade:[1.82,1.74],palms:[1.59,1.5],
  book:[1.78,1.67],wave:[1.41,1.48]};
for(const [name,label,mouth,ghost,gesture,tilt,lean,pitch,x,y,duration] of pairs){
  if(!Number.isFinite(duration))throw Error('Invalid pairing '+name);
  const quick=['Grab','Pinch','Fluster','Amazed','Nervous','Sulky'].includes(name);
  const slow=['Sleep','Dream'].includes(name);
  const onset=quick ? .55:slow?1.72:1.04,release=slow?1.4:.93;
  const envelope=t=>ease((t-.12)/(onset-.12))*ease((duration-t)/release);
  const hold=t=>ease((t-.3)/onset)*ease((duration-t)/release);
  const wobble=t=>Math.sin((t-onset)*TAU/(name==='Spin'?1.12:2.9))*hold(t);
  const focus=t=>ease(t/(onset*.64))*ease((duration-t)/.7);
  // The held pose is either fully awake or deliberately asleep.
  // Only the brief transition of an actual blink uses intermediate openings.
  const eyes=slow?blink([1.19,.19,duration-2.39,.22]):blink([duration*.69,.09,.065,.14]);
  const face=mouth==='smile'||mouth==='laugh'?1:mouth==='pout'?-.95:mouth==='worry'?-.5:0;
  write(name,duration,{
    tilt:t=>tilt*envelope(t)+(name==='Spin'?7:slow?1.4:2.1)*wobble(t),
    lean:t=>lean*hold(t)+.8*wobble(t),
    nod:t=>pitch*envelope(t)+(quick?4:1.4)*wobble(t),
    x:t=>x*focus(t)+(name==='Read' ? .49*Math.sin(4*t)*hold(t):0)+(name==='Nervous' ? .29*Math.sin(7*t)*hold(t):0),
    y:t=>y*focus(t),left:eyes,right:eyes,
    form:t=>face*envelope(t),
    mouth:t=>(mouth==='laugh' ? .84:mouth==='round' ? .52:mouth==='tiny' ? .19:0)*envelope(t)
  });
  const [rise,fall]=pacing[gesture]||[onset,release];
  reactions[name]={label,mouth,ghost,gesture,onset:Math.max(onset,rise),release:fall};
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
