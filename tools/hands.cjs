// Matched close-ups of the live mesh. Supply the locally built v08 page
// in the same environment variable as the paired recording.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path');
const {output}=require('../production/preview/build-offline.cjs');
async function capture(){
  if(!process.env.TLIPOCA_V08_HTML)throw Error('Set TLIPOCA_V08_HTML to a v08 offline preview');
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:1140,height:900},deviceScaleFactor:2,offline:true});
    await page.goto(pathToFileURL(output).href);
    await page.waitForFunction(()=>window.tlipoca);
    await page.evaluate(html=>{
      const frame=document.createElement('iframe');
      frame.style.cssText='position:absolute;left:-1200px;width:1140px;height:900px';
      frame.srcdoc=html;document.body.append(frame);
    },fs.readFileSync(process.env.TLIPOCA_V08_HTML,'utf8'));
    await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.tlipoca);
    const image=await page.evaluate(()=>{
      const poses=[['Reach',1004,773],['Vow',735,995],['Grab',333,915],['Cuddle',618,1053]];
      const sheet=document.createElement('canvas');
      sheet.width=1200;sheet.height=574;
      const g=sheet.getContext('2d');
      g.fillStyle='#28242d';g.fillRect(0,0,1200,574);
      g.textAlign='center';g.textBaseline='middle';
      for(const [j,view] of [document.querySelector('iframe').contentWindow,window].entries()){
        const c=view.document.querySelector('canvas'),p=view.tlipoca.player;
        c.style.cssText='width:810px;height:1064px';p.stop();
        const y=54+260*j;
        g.fillStyle=j?'#ffc7cb':'#d6d1db';g.font='bold 24px sans-serif';
        g.fillText(j?'v09':'v08',47,y+130);
        for(const [i,[id,x,y0]] of poses.entries()){
          const x0=94+276*i;
          p.sample(0);
          for(let k=1;k<=12;k++)p.sample(1.8+k/60,id,1.8+k/60,1/60);
          const scale=Math.min(c.width/1402,c.height/1842);
          const bg=g.createLinearGradient(0,y,0,y+258);
          bg.addColorStop(0,'#aca5b1');bg.addColorStop(1,'#817b8d');
          g.fillStyle=bg;g.fillRect(x0,y,274,258);
          g.drawImage(c,c.width/2+(x-676-252)*scale,c.height+(y0-1752-237)*scale,
            504*scale,474*scale,x0,y,274,258);
          if(!j){
            g.fillStyle='#faecee';g.font='500 23px Microsoft YaHei';
            g.fillText(tlipoca.reactions[id].label,x0+137,27);
          }
        }
      }
      return sheet.toDataURL().split(',')[1];
    });
    fs.writeFileSync(path.resolve(__dirname,'../production/preview/Hands.png'),Buffer.from(image,'base64'));
  }finally{await browser.close()}
}
capture().catch(e=>{console.error(e);process.exitCode=1});
