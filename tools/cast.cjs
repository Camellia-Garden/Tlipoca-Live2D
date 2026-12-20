// Additional registered parts for the WebGL rig. Source coordinates refer to the supplied portraits.
const fs=require('node:fs'),path=require('node:path');
const {createCanvas,loadImage,Path2D,ImageData}=require('@napi-rs/canvas');
const {initializeCanvas,writePsdBuffer}=require('ag-psd');
initializeCanvas(createCanvas,(w,h)=>new ImageData(w,h));
const root=path.resolve(__dirname,'..'),images=path.join(root,'image');
const paths=fs.readdirSync(images,{recursive:true}).filter(n=>n.endsWith('.png'));
const output=path.join(root,'production/model/ensemble');
const parts=[];
function make(name,w,h,paint){
  const c=createCanvas(w,h),g=c.getContext('2d');
  paint(g);parts.push({name,w,h,c});
}
async function cut(name,id,x,y,w,h,outline,filter='none'){
  const image=await loadImage(path.join(images,paths.find(n=>path.basename(n).startsWith(id+'_'))));
  make(name,w,h,g=>{
    g.save();g.translate(-x,-y);if(outline)g.clip(new Path2D(outline));
    g.filter=filter;g.drawImage(image,0,0);g.restore();
  });
}
async function partsFromPortraits(){
  // Hands and the spirit now have continuous geometry in the player.
  await cut('kitten',3499,278,527,267,353,'M281 670 L321 664 L305 634 L329 644 Q345 573 369 539 L414 589 L437 592 Q499 560 536 559 Q537 642 516 662 L526 676 L503 692 L489 714 L461 755 L425 794 L405 849 L317 870 Q283 862 309 798 L375 794 L386 760 Q286 795 287 744 Q290 714 332 699 L330 679 L282 678Z');
  await cut('blade',3865,0,0,1900,1050,'M0 0 H1900 V1050 H1630 L1391 891 L1232 1050 L1159 1050 L1351 719 L1200 440 L1080 399 L900 277 L440 258 L0 290Z');
}
function extras(){
  function art(name,w,h,paint){
    make(name,w,h,g=>{
      const ink=(d,fill,line,size=2)=>{
        const p=new Path2D(d);g.lineJoin=g.lineCap='round';
        if(fill){g.fillStyle=fill;g.fill(p)}
        if(line){g.strokeStyle=line;g.lineWidth=size;g.stroke(p)}
      };
      paint(ink,g);
    });
  }
  // Front panel behind lifted sleeves, on the neutral costume's centre line.
  art('reaperLining',480,224,p=>{
    p('M0 0 H480 V224 H0Z','#262326');
    p('M145 0 H336 L402 224 H83Z','#faf9fa');
  });
  art('apron',560,786,(ink,g)=>{
    const grad=g.createLinearGradient(0,0,0,440);
    grad.addColorStop(0,'#d5d3d4');grad.addColorStop(.67,'#fff');
    ink('M85 30 Q200 27 265 44 Q348 27 472 30 L550 785 H10Z','#262028','#241e25',4);
    ink('M90 53 L177 35 L207 190 L85 740 L38 750Z','#392c36');
    ink('M462 57 L383 33 L348 190 L470 740 L513 760Z','#402e3d');
    ink('M207 9 L342 9 L354 217 L480 785 H72 L192 217Z',grad,'#66595e',3);
    for(const x of [214,226,330,342])ink('M'+x+' 10 L'+x+' 215 L'+(x<260?x-130:x+120)+' 785',null,'#c0b8b9',2);
    for(const [y,r] of [[145,9],[282,12],[430,8],[592,11],[744,9]])ink('M274 '+(y-2*r)+' l'+r+' '+2*r+' l-'+r+' '+2*r+' l-'+r+' -'+2*r+'Z','#292329');
    g.globalCompositeOperation='destination-in';
    const a=g.createLinearGradient(0,26,0,64);a.addColorStop(0,'#0000');a.addColorStop(1,'#000');g.fillStyle=a;g.fillRect(0,0,560,786);
  });
  art('book',640,374,(p,g)=>{
    p('M9 65 L275 26 L321 88 L380 22 L631 68 L614 349 L352 330 Q318 366 284 333 L19 344Z','#582231','#311f2c',9);
    p('M17 52 Q179 -14 319 66 Q450 -8 624 51 L605 325 Q454 282 320 330 Q151 283 29 321Z','#dbbc99','#765044',5);
    for(const mirror of [0,1]){
      g.save();
      if(mirror){g.translate(640,0);g.scale(-1,1)}
      p('M27 33 Q177 -12 319 63 L320 313 Q201 256 39 297Z','#ffefd8','#a67d66',4);
      p('M51 52 Q171 16 295 74 L295 277 Q194 238 63 269Z',null,'#bd9879',2);
      p('M169 55 Q179 85 206 82 Q182 94 178 122 Q167 97 142 90 Q168 86 169 55Z','#b36d5b');
      for(let i=0;i<7;i++){
        const y=124+i*18;
        p('M85 '+y+' q86 -14 '+(i%3===0?148:187)+' '+(i%3===0?3:10),null,'#b3947e',4);
      }
      g.restore();
    }
    p('M322 70 L321 321 L348 360 L358 343 L376 349 L338 311 L339 66Z','#ad4550');
  });
  art('alarm',130,132,p=>{
    p('M7 27 Q54 56 71 5 Q78 50 120 35 Q84 61 109 95 Q65 70 47 122 Q48 77 9 85 Q43 62 7 27Z','#fff0bc','#825e65',4);
  });
  art('pole',36,1520,(p,g)=>{
    const a=g.createLinearGradient(0,0,36,0);
    for(const [k,c] of [[0,'#16141b'],[.25,'#322932'],[.56,'#43343b'],[.60,'#f2ecdf'],[.68,'#b19f9a'],[.74,'#2c242a'],[1,'#19151c']])a.addColorStop(k,c);
    p('M1 0 H35 V1520 H1Z',a,'#18141c',2);
  });
  art('tear',28,54,p=>{p('M10 2 C12 23 25 28 23 41 Q20 55 7 49 Q-1 42 5 29Z','#deeff5dc','#a78284',1.4);p('M10 32 Q5 41 10 44',null,'white',3)});
  art('star',92,108,p=>p('M46 3 Q50 47 88 54 Q51 58 46 105 Q40 60 4 54 Q41 48 46 3Z','#fff9cc','#bc8470',3));
  art('heart',90,80,p=>p('M45 75 C-40 22 24 -20 45 19 C69 -20 127 22 45 75Z','#f4b6c3','#aa6570',3));
  art('anger',111,85,p=>p('M6 9 Q10 34 32 27 T62 39 M44 56 Q54 78 78 69 T105 80',null,'#8e323d',8));
  art('stress',90,123,p=>{for(let i=0;i<5;i++)p('M'+(12+i*15)+' 4 v'+[60,106,78,96,59][i],null,'#66516fb8',4)});
  art('zed',50,48,p=>p('M7 8 L38 7 L11 39 L44 39',null,'#4b404d',8));
  art('shade',340,170,(p,g)=>{
    const a=g.createLinearGradient(0,0,0,170);a.addColorStop(0,'#31243700');a.addColorStop(.5,'#38254865');a.addColorStop(1,'#31243700');
    g.fillStyle=a;g.fillRect(0,0,340,170);
    g.globalCompositeOperation='destination-in';
    const edge=g.createLinearGradient(0,0,340,0);
    for(const [x,c] of [[0,'#0000'],[.24,'#000'],[.76,'#000'],[1,'#0000']])edge.addColorStop(x,c);
    g.fillStyle=edge;g.fillRect(0,0,340,170);
  });
  art('butterfly',152,102,p=>{
    for(const side of [0,1]){
      const x=side?144:8,s=side?-1:1;
      p('M76 66 Q'+(x+15*s)+' -14 '+x+' 7 Q'+(x-7*s)+' 54 '+(x+18*s)+' 59 Q'+(x+12*s)+' 101 74 76Z','#e6a034','#49302c',5);
      p('M76 66 L'+(x+18*s)+' 59 M76 66 L'+(x+10*s)+' 29 M76 66 L'+(x+34*s)+' 85',null,'#613c2b',2);
    }
    p('M73 46 Q76 39 79 46 L77 90 H75Z','#42291d');
  });
  for(const [name,d] of Object.entries({
    smile:'M13 24 Q25 30 33 29 M40 29 Q54 28 61 22',worry:'M18 29 Q24 24 30 28 T42 27 T55 28',
    round:'M26 25 C26 13 48 13 48 25 C48 37 26 37 26 25Z',tiny:'M31 24 Q38 20 43 26 Q38 29 31 24Z',
    pout:'M25 24 Q32 20 37 24 Q44 29 49 24',laugh:'M16 19 Q36 26 57 18 Q53 43 37 43 Q20 41 16 19Z'
  }))art(name,74,52,(p,g)=>{
    const a=g.createRadialGradient(37,26,12,37,26,21);a.addColorStop(0,'#fff7f5');a.addColorStop(1,'#fff7f500');g.fillStyle=a;g.fillRect(0,0,74,52);
    p(d,['round','tiny','laugh'].includes(name)?'#cb716e':null,'#814842',1.9);
    if(name==='laugh')p('M24 33 Q39 27 49 34 Q36 47 24 33Z','#f49a93');
  });
}
async function assemble(){
  await partsFromPortraits();extras();
  fs.mkdirSync(output,{recursive:true});
  const width=4096,height=4096,atlas=createCanvas(width,height),g=atlas.getContext('2d');
  const index={},children=[];
  let x=6,y=6,dy=0;
  for(const {name,w,h,c} of parts.sort((a,b)=>b.h-a.h)){
    if(x+w>width-6){x=6;y+=dy+12;dy=0}
    if(y+h>height-6)throw Error('atlas full '+name);
    g.drawImage(c,x,y);index[name]=[x,y,w,h];
    children.push({name,left:x,top:y,imageData:c.getContext('2d').getImageData(0,0,w,h)});
    x+=w+12;dy=Math.max(dy,h);
  }
  console.log('Packed',children.length,'parts, height',y+dy);
  fs.writeFileSync(path.join(output,'cast.png'),atlas.toBuffer('image/png'));
  fs.writeFileSync(path.join(output,'cast.json'),JSON.stringify(index,null,2)+'\n');
  fs.writeFileSync(path.join(root,'production/psd/Tlipoca_Props.psd'),writePsdBuffer({
    width,height,children,imageData:g.getImageData(0,0,width,height)
  }));
}
assemble().catch(e=>{console.error(e);process.exitCode=1});
