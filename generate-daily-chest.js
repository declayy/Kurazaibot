import { mkdirSync, writeFileSync } from "node:fs";

const width=240,height=140;
const palette=["#0b0712","#120b20","#211033","#35164f","#512277","#7440aa","#a36be0","#dfc6ff","#ffe08a","#c88a38","#77451f","#3a1c24","#ff78d8","#8c4de0","#29203a","#ffffff"].map(hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16)));
const frames=[];
function render(frame){
  const pixels=new Uint8Array(width*height);pixels.fill(0);
  const rect=(x,y,w,h,c)=>{for(let yy=Math.max(0,y);yy<Math.min(height,y+h);yy++)for(let xx=Math.max(0,x);xx<Math.min(width,x+w);xx++)pixels[yy*width+xx]=c;};
  const circle=(cx,cy,r,c)=>{for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)if(x*x+y*y<=r*r)rect(cx+x,cy+y,1,1,c);};
  rect(0,0,width,height,0);rect(0,0,width,height,1);
  for(let i=0;i<22;i++){let x=(i*83+19)%width,y=(i*47+11)%height;if((i+frame)%3===0)circle(x,y,1,6+(i%3));}
  circle(120,74,57,2);circle(120,74,46,3);circle(120,74,36,4);
  rect(55,112,130,5,0);rect(68,107,104,4,14);
  const shake=frame===1?-3:frame===3?3:0,open=frame>=2;
  if(open){rect(74+shake,35,92,9,10);rect(70+shake,42,100,8,9);rect(75+shake,49,90,8,8);rect(80+shake,57,80,5,10);rect(78,57,84,4,8);}
  else{rect(70+shake,46,100,8,10);rect(74+shake,39,92,8,9);rect(78+shake,34,84,6,8);rect(78,47,84,7,8);}
  rect(72+shake,53,96,10,9);rect(67+shake,62,106,38,10);rect(73+shake,68,94,27,4);rect(69+shake,97,102,7,8);rect(64+shake,102,112,6,9);
  rect(114+shake,54,12,53,8);rect(112+shake,70,16,19,7);rect(115+shake,74,10,11,8);
  rect(70+shake,62,7,37,8);rect(163+shake,62,7,37,8);
  if(open){
    rect(94,24,7,7,8);rect(140,20,7,7,12);rect(157,35,5,5,15);
    if(frame===3){for(const [x,y,a] of [[88,23,-1],[112,15,0],[139,22,1]]){rect(x,y,24,3,7);rect(x,y+3,24,17,14);rect(x+3,y+6,18,3,a<0?6:8);rect(x+3,y+12,14,2,6);}}
  }else if(frame===1){circle(56,45,3,12);circle(185,51,2,8);}
  return pixels;
}
const push16=(out,n)=>out.push(n&255,n>>8&255);
function imageData(pixels){
  const codes=[];for(const color of pixels){codes.push(16,color,16);}codes.push(17);
  const bytes=[];let bits=0,count=0;for(const code of codes){bits|=code<<count;count+=5;while(count>=8){bytes.push(bits&255);bits>>=8;count-=8;}}if(count)bytes.push(bits&255);
  const blocks=[];for(let i=0;i<bytes.length;i+=255)blocks.push(bytes.length-i>255?255:bytes.length-i,...bytes.slice(i,i+255));blocks.push(0);return [4,...blocks];
}
const out=[...Buffer.from("GIF89a")];push16(out,width);push16(out,height);out.push(0xf3,0,0);for(const rgb of palette)out.push(...rgb);
out.push(0x21,0xff,0x0b,...Buffer.from("NETSCAPE2.0"),3,1,0,0,0);
for(let frame=0;frame<4;frame++){
  out.push(0x21,0xf9,4,4);push16(out,frame===1?7:frame===3?20:13);out.push(0,0);
  out.push(0x2c);push16(out,0);push16(out,0);push16(out,width);push16(out,height);out.push(0,...imageData(render(frame)));
}
out.push(0x3b);mkdirSync(new URL("./assets/",import.meta.url),{recursive:true});writeFileSync(new URL("./assets/daily-chest.gif",import.meta.url),Buffer.from(out));
