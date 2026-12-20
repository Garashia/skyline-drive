'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const src=require('./helpers.cjs')+['materials','canvas'].map(f=>fs.readFileSync(__dirname+'/../src/'+f+'.js','utf8')).join('\n');
const {surfaceMaps,SoftwareRoad,road}=new Function(src+'\nreturn {surfaceMaps,SoftwareRoad,road}')();
test('packed procedural maps repeat deterministically and contain real relief',()=>{
  for(const wall of [false,true]){
    const {width,height,pixels,relief}=surfaceMaps(wall);
    assert.equal(width,512);assert.equal(height,wall?128:512);
    assert.equal(pixels.length,width*height*4);
    assert.deepEqual(surfaceMaps(wall).pixels,pixels);
    assert.ok(relief>0&&relief<.03);
    const lo=[255,255,255,255],hi=[0,0,0,0];
    for(let i=0;i<pixels.length;i++){
      const k=i%4;
      lo[k]=Math.min(lo[k],pixels[i]);hi[k]=Math.max(hi[k],pixels[i]);
    }
    for(let k=0;k<4;k++)assert.ok(hi[k]-lo[k]>100);
    for(let k=1;k<=2;k++)assert.ok(lo[k]<100&&hi[k]>155);
  }
});
test('software depth march displaces near samples and leaves the distance unchanged',()=>{
  const surface=Object.create(SoftwareRoad.prototype);
  surface.map=surfaceMaps(false);
  surface.buffer={
    canvas:{},putImageData(){},
    createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)}}
  };
  const draw=enabled=>{
    surface.draw({drawImage(){}},{x:0,y:road.y(0)+1,z:0,yaw:0},320,200,200,88,enabled);
    return surface.frame.data.slice();
  };
  const flat=draw(false),relief=draw(true);
  const row=surface.frame.width*4;
  assert.deepEqual(flat.subarray(0,row*4),relief.subarray(0,row*4));
  assert.ok(relief.subarray(-row*20).some((val,i)=>Math.abs(val-flat[flat.length-row*20+i])>18));
  assert.deepEqual(flat,draw(false));
});
