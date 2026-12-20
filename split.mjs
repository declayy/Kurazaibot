import {PNG} from 'pngjs';import{readFileSync as read, writeFileSync as write, mkdirSync}from 'node:fs';
mkdirSync('art',{recursive:true});
for(let i=0;i<4;i++){
const src=PNG.sync.read(read('atlas'+i+'.png'));console.log(i,src.width,src.height);
const w=Math.floor(src.width/4)-10,h=Math.floor(src.height/3)-10;
for(let j=0;j<12;j++){
const p=new PNG({width:w,height:h});
PNG.bitblt(src,p,Math.round(j%4*src.width/4)+5,Math.round(Math.floor(j/4)*src.height/3)+5,w,h,0,0);
write('art/'+((i+1)*100+j+1)+'.png',PNG.sync.write(p));
}
}
