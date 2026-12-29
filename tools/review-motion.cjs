// node tools/review-motion.cjs --tag=after --output=production/preview/MotionReview-v22.mp4
// Capture every rendered 60 Hz pose once, then play those frames at 30 Hz.
// Run node production/preview/build-offline.cjs first. Set FFMPEG / VIDEO_CODEC
// if needed. QA frames, chapter timings and per-frame metrics stay in reports.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const {chromium}=require('playwright'),{parseArgs}=require('node:util');
const {values}=parseArgs({options:{html:{type:'string',default:'Tlipoca.html'},
  tag:{type:'string',default:'review'},actions:{type:'string'},output:{type:'string'}}});
if(!/^[\w-]+$/.test(values.tag))throw Error('Invalid run name');
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/runtime-v22',values.tag);
fs.mkdirSync(out,{recursive:true});
const mp4=values.output?path.resolve(root,values.output):path.join(out,'review.mp4');
const metadata=path.join(out,'chapters.txt');
async function capture({id,frames,label,number,total,onset,release}){
  const {player}=tlipoca,src=document.querySelector('canvas');
  player.stop();player.state.hold=false;player.state.auto=false;player.state.follow=false;
  src.style.cssText='width:360px;height:500px';
  player.sample(0);player.play(id);player.tick(0);
  const dst=document.createElement('canvas'),g=dst.getContext('2d');
  dst.width=576;dst.height=854;
  const bg=g.createLinearGradient(0,0,0,800);
  bg.addColorStop(0,'#aea6b3');bg.addColorStop(1,'#746e85');
  const strip=document.createElement('canvas'),q=strip.getContext('2d');
  strip.width=4*270;strip.height=4*260;
  const duration=frames/60,back=duration-release;
  const cuts=[.15,.32,.5,.67,.83,1].map(f=>onset*f)
    .concat([.16,.38,.62,.87].map(f=>onset+(back-onset)*f),[.04,.18,.35,.55,.75,.93].map(f=>back+f*release));
  const cells=new Map(cuts.map((t,i)=>[Math.round(t*60),i]));
  const data=[];
  const gl=src.getContext('webgl');
  for(let i=0;i<frames;i++){
    if(i)player.tick(i*1000/60);
    const {arms,reaper}=tlipoca.scene;
    if(reaper||player.state.action!==id||Math.abs(player.state.elapsed-i/60)>.0001)
      throw Error('Wrong pose '+id+' '+i);
    const row=arms.flatMap(a=>[a.sx,a.sy,a.x,a.y,a.wx,a.wy,a.fx,a.fy,...a.cloth.rim,...a.cloth.lace,a.drape]);
    if(!row.every(Number.isFinite))throw Error('Invalid pose '+id+' '+i);
    data.push(row.map(v=>Math.round(v*1000)/1000));
    g.fillStyle=bg;g.fillRect(0,0,576,800);g.drawImage(src,0,0,576,800);
    g.fillStyle='#26242d';g.fillRect(0,800,576,54);
    g.textBaseline='middle';g.textAlign='left';g.fillStyle='#efbfc9';g.font='16px Consolas,monospace';
    g.fillText(String(number).padStart(2,'0')+' / '+total,18,826);
    g.font='600 21px Microsoft YaHei,sans-serif';g.fillStyle='#fff8f6';g.fillText(label,113,826);
    g.textAlign='right';g.fillStyle='#f0e5ec';g.font='16px Consolas,monospace';
    g.fillText('0.5×    '+(i/60).toFixed(2)+' s',558,826);
    g.fillStyle='#efa9b7';g.fillRect(0,850,576*(i+1)/frames,4);
    if(cells.has(i)){
      const cell=cells.get(i),x=(cell%4)*270,y=Math.floor(cell/4)*260;
      q.drawImage(dst,12,266,552,530,x,y,269,259);
      q.fillStyle='#211c2d';q.font='13px monospace';q.fillText((i/60).toFixed(2),x+6,y+17);
    }
    await window.addFrame(dst.toDataURL('image/jpeg',.94).split(',')[1]);
  }
  if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error '+id);
  return {data,sheet:strip.toDataURL('image/jpeg',.96).split(',')[1]};
}
async function main(){
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  let proc;
  try{
    const page=await browser.newPage({offline:true,viewport:{width:1080,height:930}});
    await page.goto(pathToFileURL(path.resolve(root,values.html)).href);
    await page.waitForFunction(()=>window.tlipoca);
    const list=await page.evaluate(async()=>{
      const actions=[];
      for(const b of document.querySelectorAll('[data-act]')){
        const id=b.dataset.act,[item]=tlipocaFiles.Motions[id];
        const motion=await (await fetch(item.File)).json();
        const frames=Math.round(motion.Meta.Duration*60),{onset=1.6,release=1.6}=tlipoca.reactions[id]||{};
        actions.push({id,label:b.textContent,frames,onset,release});
      }
      return actions;
    });
    const requested=values.actions?.split(',');
    const plan=list.filter(m=>!requested||requested.includes(m.id));
    if(!plan.length||plan.length!==(requested||list).length)throw Error('Bad action list');
    let start=0,meta=';FFMETADATA1\n';
    for(const [j,m] of plan.entries()){
      Object.assign(m,{number:j+1,total:plan.length,start:start/30});
      meta+='[CHAPTER]\nTIMEBASE=1/30\nSTART='+start+'\nEND='+(start+=m.frames)+'\ntitle='+m.label+'\n';
    }
    fs.writeFileSync(metadata,meta);
    fs.writeFileSync(path.join(out,'plan.json'),JSON.stringify(plan,null,2));
    proc=spawn(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30',
      '-vcodec','mjpeg','-i','pipe:0','-f','ffmetadata','-i',metadata,'-map','0:v','-map_chapters','1',
      '-an','-c:v',process.env.VIDEO_CODEC||'libx264','-b:v','1500k','-pix_fmt','yuv420p','-movflags','+faststart',mp4],
      {windowsHide:true,stdio:['pipe','ignore','inherit']});
    const done=once(proc,'close');
    let error;done.catch(e=>{error=e});proc.stdin.on('error',e=>{error=e});
    await page.exposeFunction('addFrame',async data=>{
      if(error||proc.exitCode!==null)throw error||Error('Encoder closed');
      if(!proc.stdin.write(Buffer.from(data,'base64')))await once(proc.stdin,'drain');
    });
    for(const m of plan){
      const {data,sheet}=await page.evaluate(capture,m);
      fs.writeFileSync(path.join(out,m.id+'.jpg'),Buffer.from(sheet,'base64'));
      fs.writeFileSync(path.join(out,m.id+'.json'),JSON.stringify(data));
      console.log(m.id,m.frames,'frames',m.start.toFixed(2),'s');
    }
    proc.stdin.end();
    if((await done)[0]!==0)throw Error('Encoding failed');
    await page.goto(pathToFileURL(mp4).href,{waitUntil:'commit'});
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    const seconds=await page.evaluate(()=>document.querySelector('video').duration);
    if(Math.round(seconds*30)!==start)throw Error('Frame count mismatch '+seconds);
    console.log(plan.length,'actions',start,'frames',seconds,'s');
  }finally{proc?.stdin.end();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
