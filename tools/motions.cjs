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
const keys={breath:'ParamBreath',tilt:'ParamAngleZ',lean:'ParamBodyAngleZ',nod:'ParamAngleY',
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
const nodBlink=blink([.48,.095,.26,.17],[2.84]);
write('Nod',3.6,{
  nod:shape([0,0],[.34,8],[.86,-25],[1.13,-25],[1.94,5],[2.36,-2],[3.6,0]),
  tilt:shape([0,0],[.55,3],[1.21,-6],[2.35,-4],[3.6,0]),
  lean:shape([0,0],[1.14,-1.4],[2.5,.6],[3.6,0]),left:nodBlink,right:nodBlink,
  x:()=>0,y:shape([0,0],[.36,-.38],[1.13,-.38],[1.75,0],[3.6,0])
});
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
