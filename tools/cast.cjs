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
    g.translate(-x,-y);if(outline)g.clip(new Path2D(outline));
    g.filter=filter;g.drawImage(image,0,0);
  });
}
async function partsFromPortraits(){
  // The ghost's tail overlaps the wrist. Preserve the fingers on the near side of the silhouette.
  const snuggle='M332 652 Q308 564 355 510 C409 443 536 445 576 501 Q600 495 625 501 L620 527 Q653 530 665 550 Q641 581 615 582 C648 762 382 761 390 943 Q390 972 420 993 Q319 937 343 839 Q343 817 333 772 L363 736 L352 723 L319 707 Q290 703 310 672Z';
  await cut('content',3502,295,454,374,546,snuggle);
  await cut('dizzy',3036,295,454,374,546,snuggle);
  await cut('puffed',3183,279,430,367,515,'M322 619 C260 542 312 502 338 491 C376 421 501 421 558 477 L593 472 L597 500 Q618 501 633 522 Q624 553 589 555 Q636 604 566 640 C501 715 357 755 371 892 Q371 922 395 937 Q309 894 323 783 L332 703 L355 694 L365 679 L336 663 Q265 693 301 637Z');
  await cut('cradle',3502,158,682,570,528,'M181 839 Q198 811 223 812 L246 806 L249 779 L265 755 L270 729 L285 726 L297 707 L310 705 L325 702 L350 697 Q374 714 359 720 L371 731 L359 745 L350 784 L346 827 Q322 938 413 985 Q381 954 395 917 Q405 875 423 848 L455 878 L536 912 L565 907 L587 918 L618 886 L638 906 L657 905 L666 916 L714 931 L690 1035 Q675 1085 628 1093 L367 1202 Q322 1195 313 1144 L283 1138 L272 1124 L251 1155 Q198 1110 208 1060 Q160 983 171 932Z');
  await cut('shyL',3896,286,440,269,640,'M316 883 L321 767 L334 554 L349 546 L349 532 L377 535 L378 514 L391 492 L407 484 L422 463 L437 459 L451 468 Q469 430 483 457 L484 473 L506 478 L525 497 L491 581 Q543 568 535 612 L551 651 L489 843 L457 1021 Q379 1095 343 1039 L299 978Z');
  await cut('shyR',3896,506,455,283,642,'M517 499 L541 479 L562 469 Q581 467 602 486 L622 491 L632 512 L659 510 L672 531 Q714 528 729 568 L701 606 Q750 592 781 614 L740 801 L724 866 L727 894 L703 1004 Q686 1051 655 1086 Q602 1062 595 1033 L576 944 L525 779 L553 645 L538 619 L542 596 L525 587Z');
  await cut('shyGhost',3896,910,554,303,379,'M916 577 L1209 550 L1209 940 L965 934 L920 782 L919 686Z');
  await cut('surprised',912,462,680,291,366,'M466 698 L554 687 L665 704 L682 744 L718 762 L693 796 C759 880 616 953 727 1027 L729 1034 Q686 1036 623 997 Q509 943 497 868 Q461 848 474 802 L497 804 L491 776Z');
  await cut('squint',3431,0,373,255,337,'M1 395 L213 381 L221 423 L245 440 L232 463 C253 556 119 660 251 699 L247 706 Q-19 637 2 467Z');
  await cut('grip',3431,171,689,256,416,'M197 810 L219 815 L211 731 L198 709 L247 701 Q257 694 259 710 L282 734 L294 782 Q335 797 346 847 L379 930 L410 924 L403 967 L291 1086 Q240 1073 184 933Z');
  await cut('chest',3431,390,590,340,475,'M409 977 Q390 923 415 888 Q390 845 432 818 Q415 778 455 750 Q450 701 488 676 L496 639 L509 610 Q531 603 540 634 L563 624 L588 678 L595 679 L622 775 L635 818 L663 841 L677 826 L693 840 L710 866 L700 973 Q679 1024 652 1044 L514 1002Z');
  await cut('gloom',3442,0,446,296,403,'M0 446 H296 V640 L210 845 H0Z');
  await cut('emptyCuff',3442,231,627,285,435,'M235 990 L269 919 L260 918 L290 878 Q279 697 369 657 L410 653 Q447 625 457 700 L471 723 L492 737 L488 787 L505 806 L468 853 Q498 904 423 924 L436 950 Q423 1004 348 1026 L335 1019 L290 1036 L279 1017 L270 1019 L275 989Z');
  await cut('cross',859,761,1002,423,424,'M795 1308 Q760 1304 790 1242 Q763 1191 799 1175 Q790 1106 846 1095 Q852 1059 863 1022 Q881 1000 896 1040 L921 1036 L927 1067 L946 1069 L1006 1199 L1028 1200 L1057 1168 L1090 1194 L1124 1190 L1134 1221 L1161 1225 L1132 1334 Q1106 1394 1060 1402 L795 1349Z');
  await cut('kitten',3499,278,527,462,578,'M284 672 L345 527 L431 588 L453 590 Q491 546 539 566 L534 672 L502 705 L523 716 L523 736 L581 722 L639 905 L670 899 L682 883 L711 903 L728 905 L716 996 Q703 1063 679 1094 L422 1036 L425 1004 L400 1008 L411 923 L402 901 L390 889 L402 864 L369 868 L315 870 L307 865 L307 799 L281 772Z');
  await cut('shine',2636,0,0,537,693);
  await cut('palm',742,742,460,168,308,'M786 561 L827 520 L860 481 Q870 476 870 497 L866 512 C875 507 883 518 876 541 Q884 561 874 589 Q878 599 889 603 Q904 614 896 636 L846 761 L783 678 L806 633 Q776 626 775 594 L751 567 Q748 561 754 550 L769 510 L790 471 Q805 466 799 501 L792 519 L782 560Z','brightness(135%) saturate(72%)');
  await cut('loose',3457,390,1010,373,720,'M456 1053 Q480 1061 524 1049 L562 1030 L572 1032 L719 1584 L705 1590 L721 1645 L702 1666 L673 1660 L654 1682 L590 1684 L567 1666 L532 1659 L486 1640 L448 1622 L415 1612 L427 1568 L403 1550Z');
  await cut('cuffL',3896,286,530,269,550,'M316 883 L321 767 L334 554 L349 546 L365 552 L384 588 L419 612 L459 607 L492 615 L508 599 L527 597 L531 612 L551 651 L489 843 L455 1015 Q379 1091 343 1034 L306 973Z');
  await cut('cuffR',3896,506,550,283,550,'M530 591 Q564 579 600 636 L648 656 Q677 643 705 627 Q743 595 775 617 L740 801 L724 866 L727 894 L703 1004 Q686 1051 655 1086 Q602 1062 595 1033 L576 944 L525 779 L553 645 L538 619 Z');
  await cut('blade',3865,0,0,1900,1050,'M0 0 H1900 V1050 H1630 L1391 891 L1232 1050 L1159 1050 L1351 719 L1200 440 L1080 399 L900 277 L440 258 L0 290Z');
  await cut('upperGrip',3865,992,1100,270,478,'M1000 1388 Q1001 1358 1023 1342 L1004 1330 L1027 1282 L1045 1288 L1071 1252 L1031 1202 L1040 1179 L1052 1171 L1063 1147 L1081 1144 L1097 1128 L1121 1127 L1137 1113 L1192 1137 L1198 1163 L1215 1157 L1220 1200 L1231 1283 Q1261 1399 1227 1459 Q1196 1566 1143 1559 L1078 1539 L1064 1485Z');
  await cut('lowerGrip',3865,494,1470,337,282,'M521 1547 Q585 1494 747 1478 L764 1487 L790 1494 L818 1489 L820 1507 L809 1519 L825 1531 L797 1581 L774 1604 L757 1612 L722 1590 L698 1641 L629 1722 L586 1737 Q515 1636 516 1584 L521 1547Z');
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
  art('apron',560,786,(ink,g)=>{
    const grad=g.createLinearGradient(0,0,0,440);
    grad.addColorStop(0,'#d5d3d4');grad.addColorStop(.67,'#fff');
    ink('M65 30 Q200 27 265 44 Q348 27 484 30 L557 785 H1Z','#262028','#241e25',4);
    ink('M90 53 L177 35 L207 190 L85 740 L38 750Z','#392c36');
    ink('M462 57 L383 33 L348 190 L470 740 L513 760Z','#402e3d');
    ink('M207 9 L342 9 L354 217 L485 785 H45 L192 217Z',grad,'#66595e',3);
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
  art('upper',202,344,(p,g)=>{
    const grad=g.createLinearGradient(20,0,145,240);
    grad.addColorStop(0,'#b8b5b5');grad.addColorStop(.41,'#fdfbf9');grad.addColorStop(1,'#e3e0df');
    p('M29 11 Q100 32 173 11 L198 258 Q177 337 94 340 Q20 332 5 252Z',grad,'#776e70',3);
    p('M32 40 L32 260 L66 302 L47 273Z M150 78 L141 263 L116 298 L171 258Z','#d0cdcb');
    p('M70 55 L54 247 L80 286 L125 266 L112 88Z','#fff');
  });
  art('ruff',216,122,p=>{
    p('M13 100 L3 53 Q14 20 47 28 Q92 -5 110 20 Q149 -9 174 37 Q214 24 211 76 L198 109 Q116 79 13 100Z','#f3c1c5','#935d6b',3);
    p('M24 52 L49 35 L56 92 L43 56 M118 86 L126 25 Q172 14 164 79 L146 43Z','#d9909c');
  });
  art('pole',36,1520,(p,g)=>{
    const a=g.createLinearGradient(0,0,36,0);
    for(const [k,c] of [[0,'#16141b'],[.25,'#322932'],[.56,'#43343b'],[.60,'#f2ecdf'],[.68,'#b19f9a'],[.74,'#2c242a'],[1,'#19151c']])a.addColorStop(k,c);
    p('M1 0 H35 V1520 H1Z',a,'#18141c',2);
  });
  art('pink',126,65,(p,g)=>{
    g.translate(63,32);g.scale(1,.51);const a=g.createRadialGradient(0,0,3,0,0,62);
    a.addColorStop(0,'#ff697983');a.addColorStop(1,'#ff98a300');g.fillStyle=a;g.fillRect(-63,-63,126,126);
    for(let x=-21;x<=22;x+=10)p('M'+x+' -6 l-5 14',null,'#d6626875',1.7);
  });
  art('tear',28,54,p=>{p('M10 2 C12 23 25 28 23 41 Q20 55 7 49 Q-1 42 5 29Z','#deeff5dc','#a78284',1.4);p('M10 32 Q5 41 10 44',null,'white',3)});
  art('star',92,108,p=>p('M46 3 Q50 47 88 54 Q51 58 46 105 Q40 60 4 54 Q41 48 46 3Z','#fff9cc','#bc8470',3));
  art('heart',90,80,p=>p('M45 75 C-40 22 24 -20 45 19 C69 -20 127 22 45 75Z','#f4b6c3','#aa6570',3));
  art('anger',111,85,p=>p('M6 9 Q10 34 32 27 T62 39 M44 56 Q54 78 78 69 T105 80',null,'#8e323d',8));
  art('stress',90,123,p=>{for(let i=0;i<5;i++)p('M'+(12+i*15)+' 4 v'+[60,106,78,96,59][i],null,'#66516fb8',4)});
  art('zed',50,48,p=>p('M7 8 L38 7 L11 39 L44 39',null,'#4b404d',8));
  art('shade',340,170,(p,g)=>{
    const a=g.createLinearGradient(0,0,0,170);a.addColorStop(0,'#31243700');a.addColorStop(.5,'#38254865');a.addColorStop(1,'#31243700');
    p('M0 85 Q18 -4 180 0 Q335 0 339 82 Q341 175 165 168 Q8 171 0 85',a);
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
    const a=g.createRadialGradient(37,26,22,37,26,33);a.addColorStop(0,'#fff7f5');a.addColorStop(1,'#fff7f500');g.fillStyle=a;g.fillRect(0,0,74,52);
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
