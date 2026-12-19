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
  // The ghost's tail overlaps the wrist. Preserve the fingers on the near side of the silhouette.
  const snuggle='M332 652 Q308 564 355 510 C420 446 527 447 580 506 Q601 498 621 502 L618 526 Q647 526 663 550 Q644 578 618 582 C645 758 382 761 390 943 Q390 972 420 993 Q319 937 349 839 L352 750 L384 720 L354 698 Q299 719 302 685 Q305 672 332 652Z';
  await cut('content',3502,295,454,374,546,snuggle);
  await cut('dizzy',3036,295,454,374,546,snuggle);
  await cut('puffed',3183,279,430,367,515,'M322 619 C277 575 286 502 348 495 C397 430 493 415 558 477 L593 472 L593 500 Q614 501 629 522 Q622 553 587 555 Q623 609 571 634 C523 725 357 755 371 892 Q371 922 395 937 Q309 894 332 783 L340 720 L369 683 L336 663 Q265 693 301 637Z');
  await cut('shyGhost',3896,910,554,303,379,'M916 577 L1209 550 L1209 940 L965 934 L920 782 L919 686Z');
  await cut('surprised',912,462,680,291,366,'M466 698 L554 687 L665 704 L682 744 L718 762 L693 796 C759 880 616 953 727 1027 L729 1034 Q686 1036 623 997 Q509 943 497 868 Q461 848 474 802 L497 804 L491 776Z');
  await cut('squint',3431,0,373,255,337,'M1 395 L213 381 L221 423 L245 440 L232 463 C253 556 119 660 251 699 L247 706 Q-19 637 2 467Z');
  await cut('gloom',3442,0,446,296,403,'M0 446 H296 V640 L210 845 H0Z');
  await cut('shine',2636,0,0,537,693);
  // Continue the tail contour beneath the gripping fingers in the portrait.
  // This area is visible while the companion is still approaching.
  for(const {name,c} of parts){
    if(!['content','dizzy','puffed'].includes(name))continue;
    const g=c.getContext('2d'),puffed=name==='puffed';
    g.save();g.resetTransform();
    const edge=new Path2D(puffed?'M56 230 Q46 277 43 345 L129 244Z':'M58 242 Q49 295 43 369 L137 269Z');
    g.fillStyle='white';g.fill(edge);
    g.lineWidth=3;g.strokeStyle='#947f81';
    g.stroke(new Path2D(puffed?'M56 232 Q46 277 43 345':'M58 245 Q49 295 43 369'));
    g.restore();
  }
  // Skin only. No wrist trim, sleeves or garment pixels travel with a hand.
  await cut('knuckles',3896,370,446,118,119,'M375 533 Q382 506 392 500 Q395 486 405 488 Q411 472 423 475 Q432 457 443 462 L460 468 L476 474 Q482 479 478 492 L475 522 Q473 532 465 526 L464 544 Q462 553 450 548 Q451 564 437 556 Q430 565 419 557 L400 548Z');
  await cut('touch',3502,244,713,112,174,'M251 796 L264 783 Q263 752 281 756 Q285 736 298 732 Q307 710 313 723 Q319 785 326 780 Q329 738 353 738 Q343 760 349 821 L343 838 Q320 839 284 883 L251 845Z');
  await cut('pinch',3431,195,689,107,174,'M198 704 L220 711 L239 714 L246 703 Q253 689 262 704 L282 735 L296 787 L288 824 L294 859 L268 845 L226 805 L211 763 L201 754Z');
  await cut('holdHigh',3865,1025,1104,132,135,'M1032 1211 L1039 1179 L1050 1173 Q1053 1146 1065 1150 L1074 1130 L1085 1129 L1094 1112 L1139 1140 L1146 1175 Q1107 1199 1084 1228 L1066 1229 Q1048 1198 1032 1211Z');
  await cut('holdLow',3865,700,1481,134,141,'M707 1585 L715 1553 L732 1510 L750 1500 L818 1488 L812 1507 L811 1514 L825 1528 L798 1580 L777 1605 Q762 1616 746 1596 L724 1581Z');
  await cut('kitten',3499,278,527,267,353,'M281 670 L321 664 L305 634 L329 644 Q345 573 369 539 L414 589 L437 592 Q499 560 536 559 Q537 642 516 662 L526 676 L503 692 L489 714 L461 755 L425 794 L405 849 L317 870 Q283 862 309 798 L375 794 L386 760 Q286 795 287 744 Q290 714 332 699 L330 679 L282 678Z');
  await cut('palm',742,745,460,156,247,'M786 561 L827 520 L860 481 Q870 476 870 497 L866 512 C875 507 883 518 876 541 Q884 561 874 589 Q878 599 889 603 Q904 614 896 636 L869 699 L782 670 L806 633 Q776 626 775 594 L751 567 Q748 561 754 550 L769 510 L790 471 Q805 466 799 501 L792 519 L782 560Z','brightness(140%) saturate(72%)');
  await cut('blade',3865,0,0,1900,1050,'M0 0 H1900 V1050 H1630 L1391 891 L1232 1050 L1159 1050 L1351 719 L1200 440 L1080 399 L900 277 L440 258 L0 290Z');
}
// All forearms share registration only. Local y=35 is the wrist, y=442 the elbow.
function sleeves(art){
  function silk(g,stops){
    const gradient=g.createLinearGradient(0,0,300,30);
    for(const [x,c] of stops)gradient.addColorStop(x,c);
    return gradient;
  }
  art('maidUpper',180,352,(p,g)=>{
    p('M22 7 Q86 17 158 7 L177 271 Q168 347 90 349 Q11 344 3 271Z',silk(g,[[0,'#ccc8c9'],[.25,'#fafafa'],[.5,'#e7e5e5']]),'#62535a',3);
    p('M23 18 L163 19 L161 112 L110 76 L47 133 L24 88Z','#a29c9e66');
    p('M40 126 L28 273 L66 309 L49 270 L87 283 L47 245Z M155 108 L137 228 L100 283 L157 247Z','#d8d5d5');
  });
  art('maidBell',300,524,(p,g)=>{
    p('M26 91 L17 42 Q33 22 63 30 Q75 7 114 13 Q148 -3 175 12 Q204 3 231 24 Q267 12 280 43 L270 96Z','#ffdadc','#966770',3);
    p('M22 44 Q44 18 64 32 L77 76 L46 40 L43 63 M76 20 L109 15 L114 57 L103 29 L91 62 M169 10 Q180 17 186 63 L165 32 L146 17 M229 24 L225 49 L245 22 L239 58 L257 35 L277 50 L268 83 L233 77Z','#ecb0b8');
    p('M64 30 L71 61 M113 12 L120 46 M172 12 L182 54 M232 24 L225 54',null,'#be848780',2);
    p('M6 85 Q27 60 62 66 Q80 45 120 57 Q149 38 184 55 Q212 38 241 64 Q277 60 294 84 L237 445 Q226 507 156 520 Q92 519 66 451Z',silk(g,[[0,'#d5d1d2'],[.18,'#f7f6f6'],[.52,'#fff'],[.77,'#f9fafa'],[1,'#c4bfc0']]),'#635659',3.2);
    p('M8 86 Q23 65 42 69 L80 357 L60 290 L80 410 L108 461 L191 471 L226 422 L246 364 L236 448 Q225 504 156 518 Q97 516 68 449Z','#c3bfc0');
    p('M48 74 L108 371 L107 426 L77 325 M63 66 L89 84 L131 358 L110 278 M120 56 L144 379 L133 316 L120 99 L110 71 M181 55 L200 52 L178 367 L172 410 L178 203 M275 69 L227 357 L213 412 L204 408 L246 94 L239 64Z','#e8e7e7');
    p('M73 372 L103 432 L131 464 L166 474 L209 451 L234 418 L217 466 L165 494 L121 484 L86 452Z','#d5d2d2');
    p('M97 85 L134 346 L151 408 L119 265 M156 78 L165 323 L176 91 M220 77 L201 330 L239 79Z','#fff');
    p('M59 67 L102 300 M241 65 L220 264 M118 56 L123 103 M181 55 L181 79',null,'#b7b2b380',1.8);
  });
  art('reaperUpper',180,352,(p,g)=>{
    p('M5 53 Q25 2 94 7 Q168 12 175 69 L170 292 Q141 349 85 348 Q22 343 9 287Z',silk(g,[[0,'#1c191c'],[.3,'#494647'],[.53,'#282426']]),'#171519',4);
    p('M13 106 L67 179 L88 248 L92 206 L165 100 L167 132 L100 249 L84 289 L50 190 L16 133Z','#242122');
    p('M13 103 Q27 45 87 43 Q147 46 169 99 L166 116 L144 94 L90 144 L32 92 L14 115Z','#353234','#171519',3);
    p('M90 73 L112 96 L90 126 L68 96Z','#271f24','#171519',3);
    p('M90 81 L101 97 L90 114 L78 96Z','#83232a');
  });
  art('reaperBell',300,524,(p,g)=>{
    p('M38 46 Q149 -31 262 46 L259 86 L40 86Z','#811b24','#20191b',4);
    p('M50 47 Q110 5 189 22 L99 31 L88 53Z M214 30 L246 43 L227 58Z','#d94853');
    p('M12 54 Q148 4 288 54 L238 405 Q229 494 152 519 Q70 502 60 413Z',silk(g,[[0,'#1b181c'],[.22,'#363334'],[.53,'#4a4747'],[.86,'#292628'],[1,'#151316']]),'#151316',4);
    p('M14 57 L57 53 L84 368 L110 432 L85 403 L128 480 L153 502 L194 452 L219 329 L241 197 L279 105 L237 400 Q228 493 152 517 Q71 497 62 411Z','#201d20');
    p('M67 98 L104 281 L104 388 L80 257 M113 96 L153 339 L174 399 L171 240 L196 122 L163 217 L155 289 M235 98 L195 315 L210 165Z','#19171b72');
    p('M88 124 L120 309 L118 126 M186 97 L191 153 L226 128 L199 265 L241 88Z','#ffffff0e');
    p('M17 71 L66 90 L151 165 L230 89 L283 70 L272 135 L222 148 L151 216 L78 147 L26 134Z','#292729','#141315',3);
    p('M20 89 L66 106 L151 181 L231 105 L281 88 M25 124 L75 136 L151 204 L224 134 L275 123 M72 146 L107 377 M220 148 L191 368',null,'#565052',2);
    p('M12 54 Q150 5 288 54 L283 89 L216 81 L151 134 L93 81 L17 89Z','#242123','#171416',4);
    p('M14 54 Q146 6 286 54 L285 65 Q142 24 15 66Z','#a22833');
    p('M149 58 L185 104 L150 155 L115 104Z M150 221 L174 259 L150 319 L126 259Z','#363133','#141215',4);
    p('M149 69 L175 104 L150 142 L125 104Z','#9c1c29','#190f13',3);
    p('M149 69 L144 106 L124 104Z','#fa6770');
    p('M144 106 L174 104 L149 141Z','#5b141f');
    p('M150 235 L159 260 L150 281 L141 260Z','#191719');
  });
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
  art('dozy',244,146,p=>{
    p('M101 46 L113 9 Q121 1 163 29 Q179 13 200 18 L191 50Z','#f6cbca','#744e51',3);
    p('M27 109 C48 8 169 8 205 67 Q219 101 239 83 Q226 125 174 110 Q145 97 110 120 Q47 139 27 109Z','#fffdf7','#604f55',4);
    p('M30 90 C-13 120 30 151 62 124 M124 99 C93 141 161 139 172 101','#fffdf9','#604f55',4);
    p('M66 73 l-13 11 M129 67 l17 6',null,'#544750',11);
    p('M32 98 l13 -1 M159 87 l16 -2',null,'#fac3c4',10);
  });
  art('alarm',130,132,p=>{
    p('M7 27 Q54 56 71 5 Q78 50 120 35 Q84 61 109 95 Q65 70 47 122 Q48 77 9 85 Q43 62 7 27Z','#fff0bc','#825e65',4);
  });
  sleeves(art);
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
  fs.writeFileSync(path.join(root,'production/psd/Tlipoca_Reactions.psd'),writePsdBuffer({
    width,height,children,imageData:g.getImageData(0,0,width,height)
  }));
}
assemble().catch(e=>{console.error(e);process.exitCode=1});
