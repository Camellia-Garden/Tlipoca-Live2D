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
  // Keep the exact two visible contours of portrait 3499. Bridge the
  // masked chest under the two paws, behind the forward bell and fingers.
  await cut('kittenBody',3499,250,500,360,450,
    'M387 762 L461 754 L463 787 Q438 790 423 853 L396 921 Q365 913 401 856 Q372 867 316 869 Q291 844 309 801 Q320 793 368 793 L380 771Z');
  const g=parts.at(-1).c.getContext('2d');
  g.globalCompositeOperation='destination-over';
  g.fillStyle='#242125';g.strokeStyle='#131115';g.lineWidth=6;
  const chest=new Path2D('M125 157 Q99 243 103 304 Q123 364 177 354 Q223 343 217 278 L236 176Z');
  g.fill(chest);g.stroke(chest);
  await cut('kitten',3499,250,500,360,450,
    'M356 616 Q362 564 393 532 Q414 546 437 590 L453 592 Q503 555 538 557 Q545 589 531 643 L516 685 L500 711 Q472 770 435 788 Q400 800 385 776 Q378 759 401 729 L393 729 Q356 772 317 773 Q282 771 287 736 Q292 713 337 698 L330 676 L300 678 L300 671 L329 669 L333 652 L312 639 L314 634 L336 644Z');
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
  art('alarm',130,132,p=>{
    p('M7 27 Q54 56 71 5 Q78 50 120 35 Q84 61 109 95 Q65 70 47 122 Q48 77 9 85 Q43 62 7 27Z','#fff0bc','#825e65',4);
  });
  // A hand-lettered shock accent, expanding echoes and two shiver strokes.
  art('shock',116,178,p=>{
    const mark='M45 105 L29 28 C25 -1 91 -1 87 28 L71 105 Q58 113 45 105 Z M58 123 C84 123 84 165 58 165 C32 165 32 123 58 123Z';
    p(mark,'#ffda85','#fff8ed',13);p(mark,'#ffdc84','#703f4e',6);
    p('M43 29 Q46 22 54 23',null,'#fffbe8',6);
  });
  art('echo',220,142,p=>{
    const rays='M13 126 Q21 60 77 19 M207 126 Q199 60 143 19';
    p(rays,null,'#96565c',13);p(rays,null,'#ffe6a0',8);
  });
  art('shiverLines',95,156,p=>{
    const line='M16 13 Q46 31 27 54 Q21 64 40 73 Q51 80 35 95 Q25 109 44 137 M60 26 Q77 35 61 52 Q56 62 76 72 Q87 86 65 101';
    p(line,null,'#fff9ed',11);p(line,null,'#65556a',5);
  });
  art('pole',36,1520,(p,g)=>{
    const a=g.createLinearGradient(0,0,36,0);
    for(const [k,c] of [[0,'#16141b'],[.25,'#322932'],[.56,'#43343b'],[.60,'#f2ecdf'],[.68,'#b19f9a'],[.74,'#2c242a'],[1,'#19151c']])a.addColorStop(k,c);
    p('M1 0 H35 V1520 H1Z',a,'#18141c',2);
  });
  art('tear',28,54,p=>{p('M10 2 C12 23 25 28 23 41 Q20 55 7 49 Q-1 42 5 29Z','#deeff5dc','#a78284',1.4);p('M10 32 Q5 41 10 44',null,'white',3)});
  art('star',92,108,p=>p('M46 3 Q50 47 88 54 Q51 58 46 105 Q40 60 4 54 Q41 48 46 3Z','#fff9cc','#bc8470',3));
  art('heart',90,80,p=>p('M45 75 C-40 22 24 -20 45 19 C69 -20 127 22 45 75Z','#f4b6c3','#aa6570',3));
  art('anger',111,104,p=>p('M8 7 Q11 29 25 23 T46 34 Q49 49 64 46 Q76 44 86 52 M23 73 Q26 88 37 83 T52 91 Q55 99 65 94',null,'#99323c',10));
  art('flush',174,100,(p,g)=>{
    g.translate(87,50);g.scale(1,.53);
    const fade=g.createRadialGradient(0,0,3,0,0,86);
    fade.addColorStop(0,'#ff918baf');fade.addColorStop(.49,'#ff999375');fade.addColorStop(1,'#ffacaa00');
    g.fillStyle=fade;g.fillRect(-87,-90,174,180);
  });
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
  // Short broken strokes on the closed lips, as in portraits 3431 and 3499.
  // Oversample the linework for the close-up view. Only the central ink is opaque.
  const lips={
    smile:'M14 24 Q19 27 29 28 M39 28 Q51 28 60 22',
    uneasy:'M22 24 Q25 27 29 27 M36 26 Q45 25 51 28',
    quiver:'M19 23 Q21 26 26 27 M33 26 Q41 25 53 28',
    gasp:'M28 26 C29 17 46 17 46 26 C46 34 29 35 28 26Z',
    pout:'M24 28 Q36 21 49 27',
    firm:'M26 26 L48 25',
    hush:'M30 25 Q36 27 44 25',
    sigh:'M33 24 L41 27',
    tiny:'M31 24 Q38 20 43 26 Q38 29 31 24Z',
    breath:'M30 26 Q31 20 37 20 Q44 20 44 26 Q42 32 36 31 Q30 31 30 26Z'
  };
  for(const [name,path] of Object.entries(lips))art(name,222,156,(p,g)=>{
    g.scale(3,3);
    const a=g.createRadialGradient(37,26,11,37,26,22);
    a.addColorStop(0,'#fff7f6');a.addColorStop(1,'#fff7f600');
    g.fillStyle=a;g.fillRect(0,0,74,52);
    const parted=name==='tiny'||name==='breath'||name==='gasp';
    p(path,parted?'#d88780':null,parted?'#854e48':'#98635f',parted?1.8:2.25);
  });
}
async function assemble(){
  await partsFromPortraits();extras();
  fs.mkdirSync(output,{recursive:true});
  const width=4096,height=4096,atlas=createCanvas(width,height),g=atlas.getContext('2d');
  const index={},children=[];
  let x=6,y=6,dy=0;
  // Preserve UVs and mipmap alignment of existing art when adding effects.
  const additions=new Set(['shock','echo','shiverLines']);
  const order=(a,b)=>Number(additions.has(a.name))-Number(additions.has(b.name))||b.h-a.h;
  for(const {name,w,h,c} of parts.sort(order)){
    if(x+w>width-6){x=6;y+=dy+12;dy=0}
    if(y+h>height-6)throw Error('atlas full '+name);
    if(index[name])throw Error("Duplicate region "+name);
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
