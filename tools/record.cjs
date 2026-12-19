// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
const file=path.join(__dirname,'../production/preview/Tlipoca-v04.mp4');
async function record(){
  build();
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  const ffmpeg=spawn(process.env.FFMPEG||'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30',
    '-vcodec','mjpeg','-i','pipe:0','-an','-c:v',process.env.VIDEO_CODEC||'libx264','-b:v','2850k',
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
    await page.evaluate(async()=>{
      const {player,model,reactions}=window.tlipoca;
      player.stop();
      const src=document.querySelector('canvas');
      src.style.cssText='width:408px;height:544px';
      const dst=document.createElement('canvas');
      dst.width=1080;dst.height=800;
      const ctx=dst.getContext('2d'),p=model.parameters;
      const outfit=p.ids.indexOf('ParamOutfit'),mode=p.ids.indexOf('ParamEyeMode');
      const panels=[
        ['Cuddle','Sulky'],['Spin','Dismay'],['Grab','Pinch'],['Shy','Fluster'],['Butterfly','Amazed'],
        ['Happy','Vow'],['Nervous','Victory'],['Moved','Reach'],['Dream','Reap'],['Read','Sleep']
      ];
      const bg=ctx.createLinearGradient(0,0,1080,720);
      bg.addColorStop(0,'#b2a7b1');bg.addColorStop(1,'#746e84');
      const durations={};
      for(const [id,[ref]] of Object.entries(tlipocaFiles.Motions))
        durations[id]=(await (await fetch(ref.File)).json()).Meta.Duration;
      for(let frame=0;frame<1950;frame++){
        const pair=Math.floor(frame/195),t=frame/30,at=(frame%195)/30;
        ctx.fillStyle=bg;ctx.fillRect(0,0,1080,800);
        ctx.fillStyle='#24222b';ctx.fillRect(0,720,1080,80);
        p.values[mode]=Number([2,4,7,8].includes(pair));
        panels[pair].forEach((id,i)=>{
          const length=durations[id],time=at*Math.max(1,length/6.45);
          p.values[outfit]=i;
          player.sample(t,time<length?id:'',time,i===0?1/30:0);
          ctx.drawImage(src,540*i,0,540,720);
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='600 28px Microsoft YaHei';ctx.fillStyle='#fff6f3';
          ctx.fillText(reactions[id].label,270+i*540,760);
        });
        ctx.fillStyle='#ffffff44';ctx.fillRect(539,0,2,800);
        ctx.fillStyle='#eebabe';ctx.fillRect(0,795,1080*(frame+1)/1950,5);
        await window.sendFrame(dst.toDataURL('image/jpeg',.94).split(',')[1]);
      }
    });
    ffmpeg.stdin.end();
    if((await end)[0]!==0)throw Error('Encoding failed');
    await page.goto(pathToFileURL(file).href,{waitUntil:'commit'});
    await page.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    const info=await page.evaluate(async()=>{
      const v=document.querySelector('video');v.pause();
      await new Promise(resolve=>{v.onseeked=resolve;v.currentTime=64.9});
      return [v.videoWidth,v.videoHeight,v.duration];
    });
    if(info.join(',')!=='1080,800,65')throw Error('Unexpected output '+info);
    console.log(file,info);
  }finally{ffmpeg.stdin.end();await browser.close()}
}
record().catch(e=>{console.error(e);process.exitCode=1});
