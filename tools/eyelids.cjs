// Eyelid ArtMeshes for Tlipoca. Geometry is in the original 1352 x 1770 PSD coordinates.
// Camera-left is the character's right. The tall eye area has one or two lash arcs.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createCanvas,Path2D,ImageData}=require('@napi-rs/canvas');
const {initializeCanvas,readPsd,writePsdBuffer}=require('ag-psd');
const root=path.resolve(__dirname,'..'), dir=path.join(root,'production/psd');
initializeCanvas(createCanvas,(w,h)=>new ImageData(w,h));
const psd=readPsd(fs.readFileSync(path.join(dir,'Tlipoca_v01.psd')),{useImageData:true});
const {width,height}=psd;
const pigment='#43222b';
function make(name,left,top,w,h,render){
  const c=createCanvas(w*4,h*4),ctx=c.getContext('2d');
  ctx.scale(4,4);ctx.translate(-left,-top);
  const fill=(d,color)=>{ctx.fillStyle=color;ctx.fill(new Path2D(d))};
  const stroke=(d,color,size)=>{ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke(new Path2D(d))};
  const skin=(x,y)=>{
    const gradient=ctx.createRadialGradient(x,y,0,x,y,68);
    gradient.addColorStop(0,'#fce8e6');gradient.addColorStop(.62,'#fff4f2');gradient.addColorStop(1,'#fff8f6');
    return gradient;
  };
  if(left!==696){
    fill('M512 432 L537 422 L545 411 L606 415 L629 444 L649 479 L615 537 L559 538 L531 513Z','#f6f6f6');
    fill('M535 433 L551 407 L606 409 L637 473 L648 491 L619 535 L557 536 Q531 495 535 433Z',skin(566,500));
  }
  render(fill,stroke,skin);
  if(left!==696){
    fill('M535 434 L546 407 L568 409 L561 424 L551 431 Z','#eeedef');
    stroke('M550 404 Q547 422 551 433 M571 401 L561 425','#b6b3b5',1.6);
    stroke('M534 433 Q537 420 550 402 M534 434 Q531 478 553 535','#81777a',1.95);
    stroke('M601 403 Q612 447 645 495','#958a8b',1.9);
    stroke('M614 419 Q623 455 642 486','#dbd9da',2);
  }
  const surface=createCanvas(w,h),g=surface.getContext('2d');
  g.imageSmoothingQuality='high';g.drawImage(c,0,0,w,h);
  return {name,left,top,right:left+w,bottom:top+h,imageData:g.getImageData(0,0,w,h),hidden:true};
}
const a=make('Lid_Right',505,398,145,147,(fill,stroke,skin)=>{
  fill('M512 429 L537 419 L536 412 L557 419 L607 411 L626 436 L640 466 L624 500 L618 527 L568 537 L542 520 L527 473 L519 459 Z','#f7f7f7');
  fill('M537 430 Q544 427 549 411 L607 411 Q614 434 632 457 L645 479 L624 529 L565 536 Q548 530 544 512 Q535 479 534 449 Z',skin(565,501));


  stroke('M540 472 Q573 490 618 471','#e6babc',3.6);
  fill('M526 463 Q538 466 546 467 C562 478 596 480 621 469 Q600 489 561 483 Q542 480 526 463Z',pigment);
  fill('M545 470 L534 457 L539 473 L552 478 L546 486 L558 480 Q548 474 545 470','#542f37');
  stroke('M552 459 Q576 469 605 463','#ba8384',1.25);
  stroke('M551 473 Q557 476 566 477','#94515a',1.8);
});
const b=make('Lid_Left',696,418,151,108,(fill,stroke,skin)=>{
  fill('M710 460 L732 434 L753 426 L784 428 L802 439 L810 452 L830 466 L828 480 L810 489 L798 513 L751 516 L721 493Z','#f8f8f8');
  fill('M711 457 Q728 446 739 427 L777 430 Q789 444 813 463 Q815 482 796 514 L744 516 L718 495 Z',skin(781,503));
  stroke('M739 423 Q728 442 710 457 M781 427 Q797 455 813 463 Q815 488 794 515','#a39799',1.7);
  stroke('M814 471 Q814 492 796 518','#502f32',2.6);
  stroke('M726 473 Q760 496 803 482','#edc2c1',3.8);
  fill('M721 470 Q757 490 795 478 Q810 475 822 468 Q817 477 804 483 C779 497 737 488 721 470 Z',pigment);
  fill('M796 479 L812 464 L807 481 L792 486 L799 494 L786 487Z','#55313b');
  stroke('M743 466 Q768 475 792 469','#c38988',1.35);
  stroke('M781 484 Q791 483 800 479','#99575f',1.8);
});
const twin=make('Lid_Twin',510,399,139,145,(fill,stroke,skin)=>{
  fill('M535 435 L551 410 L606 413 L627 455 L641 482 L620 532 L560 531 Q540 517 536 468Z',skin(562,507));


  fill('M522 436 Q560 458 616 446 C599 461 551 463 535 449Z',pigment);
  fill('M540 438 L533 427 L535 447 L547 451 L544 457 L553 452Z',pigment);
  fill('M537 488 C559 503 593 506 617 490 C603 511 555 516 537 488Z',pigment);
  fill('M553 497 L540 482 L544 497 L558 505 L554 512 L566 505Z',pigment);
  stroke('M555 448 L568 451 M561 502 L572 504','#9c5963',1.6);
});
const lids=[a,b,twin];
const dest=path.join(root,'reports/proof');
fs.mkdirSync(dest,{recursive:true});
for(const mode of [0,1]){
  const test=createCanvas(width,height),g=test.getContext('2d');
  for(const group of psd.children){
    if(group.hidden)continue;
    for(const layer of group.children){
      if(group.name==='04_EyeMode'?layer.name!==(mode?'Eye_Split':'Eye_Normal'):layer.hidden)continue;
      const d=layer.imageData,c=createCanvas(d.width,d.height);
      c.getContext('2d').putImageData(d,0,0);g.drawImage(c,layer.left,layer.top);
    }
  }
  for(const l of mode?[twin,b]:[a,b]){
    const d=l.imageData,c=createCanvas(d.width,d.height);
    c.getContext('2d').putImageData(d,0,0);g.drawImage(c,l.left,l.top);
  }
  fs.writeFileSync(path.join(dest,'state-c'+mode+'.png'),test.toBuffer('image/png'));
}
psd.children.push({name:'06_Lids',opened:true,children:lids});
const data=writePsdBuffer(psd);
const loaded=readPsd(data,{useImageData:true});
assert.equal(loaded.children.flatMap(g=>g.children).length,22);
const target=path.join(dir,'Tlipoca_v02.psd');
fs.writeFileSync(target,data,{flag:process.argv.includes('--replace')?'w':'wx'});
console.log(target,data.length);
