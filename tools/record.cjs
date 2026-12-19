// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
const file=path.join(__dirname,'../production/preview/Tlipoca-v05.mp4');
async function record(){
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  const ffmpeg=spawn(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','60',
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v',process.env.VIDEO_CODEC||'libx264','-b:v','4300k',
    '-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true,stdio:['pipe','ignore','inherit']});
  const end=once(ffmpeg,'close');
  let failed;
  end.catch(e=>{failed=e});
  ffmpeg.stdin.on('error',e=>{failed=e});
  try{
    const page=await browser.newPage({viewport:{width:960,height:880},offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    await page.exposeFunction('sendFrame',async data=>{
      if(failed)throw failed;
      if(ffmpeg.exitCode!==null)throw Error('FFmpeg stopped');
      if(!ffmpeg.stdin.write(Buffer.from(data,'base64')))await once(ffmpeg.stdin,'drain');
    });
    const frames=await page.evaluate(async()=>{
      const {player,model,reactions}=window.tlipoca;
      player.stop();
      const src=document.querySelector('canvas');
      src.style.cssText='width:408px;height:544px';
      const dst=document.createElement('canvas');
      dst.width=1080;dst.height=800;
      const ctx=dst.getContext('2d'),p=model.parameters;
      const outfit=p.ids.indexOf('ParamOutfit'),mode=p.ids.indexOf('ParamEyeMode');
      // Both costumes share each motion clock. Keep the full onset and release.
      const panels=['Shy','Reach','Cuddle','Grab','Reap','Happy','Vow','Dismay','Butterfly','Read'];
      const bg=ctx.createLinearGradient(0,0,1080,720);
      bg.addColorStop(0,'#b2a7b1');bg.addColorStop(1,'#746e84');
      const durations={};
      for(const [id,[ref]] of Object.entries(tlipocaFiles.Motions))
        durations[id]=(await (await fetch(ref.File)).json()).Meta.Duration;
      const counts=panels.map(id=>Math.round(durations[id]*60)+18);
      const total=counts.reduce((sum,n)=>sum+n,0);
      let frame=0;
      for(const [pair,id] of panels.entries())for(let n=0;n<counts[pair];n++,frame++){
        const t=frame/60,at=n/60;
        ctx.fillStyle=bg;ctx.fillRect(0,0,1080,800);
        ctx.fillStyle='#24222b';ctx.fillRect(0,720,1080,80);
        p.values[mode]=Number([2,4,7,8].includes(pair));
        [0,1].forEach(i=>{
          const length=durations[id],time=at;
          p.values[outfit]=i;
          player.sample(t,time<length?id:'',time,i===0?1/60:0);
          ctx.drawImage(src,540*i,0,540,720);
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='600 28px Microsoft YaHei';ctx.fillStyle='#fff6f3';
          ctx.fillText((i?'死神装':'女仆装')+'  ·  '+reactions[id].label,270+i*540,760);
        });
        ctx.fillStyle='#ffffff44';ctx.fillRect(539,0,2,800);
        ctx.fillStyle='#eebabe';ctx.fillRect(0,795,1080*(frame+1)/total,5);
        await window.sendFrame(dst.toDataURL('image/jpeg',.94).split(',')[1]);
      }
      return total;
    });
    ffmpeg.stdin.end();
    if((await end)[0]!==0)throw Error('Encoding failed');
    await page.goto(pathToFileURL(file).href,{waitUntil:'commit'});
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    const info=await page.evaluate(async()=>{
      const v=document.querySelector('video');v.pause();
      await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=v.duration-.1});
      return [v.videoWidth,v.videoHeight,v.duration];
    });
    if(info[0]!==1080||info[1]!==800||Math.round(info[2]*60)!==frames)throw Error('Unexpected output '+info);
    console.log(file,info);
  }finally{ffmpeg.stdin.end();await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1});
