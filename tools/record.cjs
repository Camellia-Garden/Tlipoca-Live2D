// Deterministic capture of the actual preview. Requires Playwright, Edge and FFmpeg.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {build,output}=require('../production/preview/build-offline.cjs');
// Optional paired close-up. Supply an offline page built at the previous revision.
const compare=process.env.TLIPOCA_V12_HTML;
const file=path.join(__dirname,'../production/preview',compare?'Companion-v12-v13.mp4':'Tlipoca-v13.mp4');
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
    if(compare){
      await page.evaluate(async html=>{
        const frame=document.createElement('iframe');
        frame.style.cssText='position:absolute;left:-1100px;top:0;width:960px;height:880px';
        frame.srcdoc=html;document.body.append(frame);
      },require('node:fs').readFileSync(compare,'utf8'));
      await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.tlipoca);
    }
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
      const before=document.querySelector('iframe')?.contentWindow;
      const old=before?.document.querySelector('canvas');
      if(before){
        before.tlipoca.player.stop();
        src.style.cssText=old.style.cssText='width:544px;height:724px';
      }
      const panels=['Reap','Pat','Happy','Vow','Victory'];
      const bg=ctx.createLinearGradient(0,0,1080,720);
      bg.addColorStop(0,'#b2a7b1');bg.addColorStop(1,'#746e84');
      const durations={};
      for(const [id,[ref]] of Object.entries(tlipocaFiles.Motions))
        durations[id]=(await (await fetch(ref.File)).json()).Meta.Duration;
      const previous={};
      if(before)for(const id of panels){
        const [ref]=before.tlipocaFiles.Motions[id];
        previous[id]=(await (await before.fetch(ref.File)).json()).Meta.Duration;
      }
      const counts=panels.map(id=>Math.round(durations[id]*60)+18);
      // Record the real live hand-off while switching grips and reaching for the companion.
      panels.push('Hold');counts.push(900);
      const transition=new Map([[0,'Happy'],[181,'Vow'],[335,'Reap'],[573,'Pat'],[722,'Victory']]);
      const total=counts.reduce((sum,n)=>sum+n,0);
      let frame=0;
      for(const [pair,id] of panels.entries())for(let n=0;n<counts[pair];n++,frame++){
        const t=frame/60,at=n/60;
        ctx.fillStyle=bg;ctx.fillRect(0,0,1080,800);
        ctx.fillStyle='#24222b';ctx.fillRect(0,720,1080,80);
        p.values[mode]=Number(!before&&[0,4].includes(pair));
        if(id==='Hold')for(const view of before?[before,window]:[window]){
          const actor=view.tlipoca.player;
          if(!n){
            actor.sample(t);actor.state.hold=true;actor.state.auto=false;
          }
          if(transition.has(n))actor.play(transition.get(n));
          if(n===810)view.document.querySelector('#reset').click();
          actor.tick(t*1000);
        }
        [0,1].forEach(i=>{
          const length=durations[id],time=at;
          if(before){
            const c=i?src:old;
            const actor=i?player:before.tlipoca.player;
            // Keep both clocks at real speed so the contact and release can be compared.
            const view=i?window:before,key=id;
            if(id!=='Hold')actor.sample(t,time<(i?length:previous[id])?key:'',time,1/60);
            const unit=Math.min(c.width/1402,c.height/1842);
            ctx.save();ctx.beginPath();ctx.rect(i*540,0,540,720);ctx.clip();
            if(id==='Reap'||id==='Pat'){
              // Keep the right edge of the frame, where the ghost retreats.
              const span=id==='Reap'?.652:.7;
              ctx.drawImage(c,c.width*(id==='Reap'?.28:1-span),c.height*(id==='Reap'?.326:.06),c.width*span,c.height*span,540*i,0,540,720);
            }
            else if(id==='Victory'||id==='Vow')ctx.drawImage(c,c.width*.21,c.height*.05,c.width*.79,c.height*.79,540*i,0,540,720);
            else ctx.drawImage(c,c.width/2-675*unit,c.height-1760*unit,1350*unit,1800*unit,540*i,0,540,720);
            ctx.restore();
            ctx.textAlign='center';ctx.textBaseline='middle';
            ctx.font='600 27px Microsoft YaHei';ctx.fillStyle=i?'#ffced1':'#e1dde4';
            ctx.fillText((i?'v13':'v12')+'   /   '+(id==='Hold'?'连续换动作':view.tlipoca.reactions[key].label),270+i*540,760);
            return;
          }
          p.values[outfit]=i;
          if(id==='Hold')tlipoca.draw();
          else if(!i)player.sample(t,time<length?id:'',time,1/60);
          else tlipoca.draw();
          ctx.drawImage(src,540*i,0,540,720);
          ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='600 28px Microsoft YaHei';ctx.fillStyle='#fff6f3';
          ctx.fillText((i?'死神装':'女仆装')+'  ·  '+(id==='Hold'?'连续换动作':reactions[id].label),270+i*540,760);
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
