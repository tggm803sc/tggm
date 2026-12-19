import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStudioCharacter } from '../src/world/game/character-2026.js';
import { applyHumanPhotoPreview } from '../src/world/avatar/human-photo-materials.js';
import {
  bakeFacePreview, decodeLocalPhoto, FACE_GUIDES, photoTransform, rasterHeader, sampleCheek, skullUvPoint
} from '../src/world/avatar/human-photo-projection.js';

function png(width,height){
  const raw=new Uint8Array(33);
  raw.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const v=new DataView(raw.buffer);
  v.setUint32(16,width);v.setUint32(20,height);
  return raw;
}

test('bounded image headers fail closed before any decode',()=>{
  assert.deepEqual(rasterHeader(png(1200,800)),{width:1200,height:800,mime:'image/png'});
  assert.throws(()=>rasterHeader(png(4000,4000)),/8 megapixels/);
  assert.throws(()=>rasterHeader(png(9000,5)),/4096/);
  assert.throws(()=>rasterHeader(png(0,10)),/PNG or JPEG/);
  assert.throws(()=>rasterHeader(new TextEncoder().encode('<svg>')),/PNG or JPEG/);
  const jpeg=new Uint8Array([255,216,255,192,0,8,8,0,20,0,30,1,255,217]);
  assert.deepEqual(rasterHeader(jpeg),{width:30,height:20,mime:'image/jpeg'});
  assert.throws(()=>rasterHeader(jpeg.slice(0,8)),/PNG or JPEG/);
});

test('too-large and malformed input never reaches the bitmap decoder',async()=>{
  const original=globalThis.createImageBitmap;
  let called=0;
  globalThis.createImageBitmap=()=>{called++;};
  try{
    await assert.rejects(decodeLocalPhoto(new Blob([png(5000,20)])),/4096/);
    await assert.rejects(decodeLocalPhoto(new Blob(['<svg>'])),/PNG or JPEG/);
    await assert.rejects(decodeLocalPhoto({size:9*1024*1024,arrayBuffer:()=>assert.fail()}),/8 MB/);
    assert.equal(called,0);
  }finally{
    if(original) globalThis.createImageBitmap=original; else delete globalThis.createImageBitmap;
  }
});

const front=[ [.25,.33],[.75,.36],[.45,.85],[.55,.60] ];
const side=[ [.72,.36],[.30,.44],[.57,.85] ];
const nearly=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-11, `${value} vs ${expected}`);

test('front and side each preserve their selected points, with mirrored and degenerate handling',()=>{
  for(const [id,points] of [['front',front],['side',side]]){
    const targets=FACE_GUIDES[id].filter(row=>row.target).map(row=>row.target);
    for(const image of [points.slice(0,3),points.slice(0,3).map(([x,y])=>[1-x,y])]){
      const transform=photoTransform(targets,image);
      targets.forEach((point,index)=>transform(...point).forEach((v,c)=>nearly(v,image[index][c])));
    }
    assert.throws(()=>photoTransform(targets,[[.1,.1],[.2,.2],[.3,.3]]),/too close/);
    assert.throws(()=>photoTransform(targets,[[.1,.1],[.2,.2],[3,.3]]),/landmarks/);
  }
  const [x,y,z]=skullUvPoint(.25,.5);
  nearly(x,0);nearly(y,0);nearly(z,1);
});

function solid(r,g,b,a=255) {
  const rgba=new Uint8ClampedArray(32*32*4);
  for(let i=0;i<rgba.length;i+=4)rgba.set([r,g,b,a],i);
  return {width:32,height:32,rgba,getContext(){return {getImageData:()=>({data:rgba})}}};
}
function mockCanvas(){
  const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>ctx.image=img,
    fillRect(){},drawImage(){}};
  return {width:1,height:1,getContext:()=>ctx};
}
function withDocument(action) {
  const before=globalThis.document;
  globalThis.document={createElement:()=>mockCanvas()};
  try{return action();}finally{if(before)globalThis.document=before;else delete globalThis.document;}
}

test('the UV baker maps the front, mirrors the optional side, and leaves the back matched to sampled tone',()=>{
  const image=solid(172,92,65), profile=solid(56,80,180);
  assert.deepEqual(sampleCheek(image,[.5,.5]),[172,92,65]);
  assert.throws(()=>sampleCheek(solid(1,1,1,0),[.5,.5]),/transparent/);
  withDocument(()=>{
    const result=bakeFacePreview(image,front,profile,side);
    assert.equal(result.tone,'#ac5c41');
    const rgba=result.canvas.getContext('2d').image.data;
    function color(u,v){const i=4*(Math.floor(u*result.canvas.width)+Math.floor(v*result.canvas.height)*result.canvas.width);return [...rgba.slice(i,i+4)];}
    assert.deepEqual(color(.25,.5),[172,92,65,255]);
    assert.deepEqual(color(.75,.5),[172,92,65,255]);
    assert.ok(color(.06,.52)[2]>120);
    assert.deepEqual(color(.06,.52),color(.44,.52));
  });
});

test('real Studio rig binds face, neckline and each garment with complete reversible cleanup',()=>{
  const avatar = buildStudioCharacter({castOutfit:'male-suit'});
  const skull=avatar.getObjectByName('studio-skull'), neck=avatar.getObjectByName('studio-neck');
  const skin=neck.material, head=skull.material;
  withDocument(()=>{
    const preview=applyHumanPhotoPreview(avatar,{face:{canvas:mockCanvas(),tone:'#ac5c41'}});
    assert.equal(preview.faceApplied,true);
    assert.notEqual(skull.material,head);
    assert.equal(skull.material.map.colorSpace,'srgb');
    assert.equal(neck.material.color.getHexString(),'ac5c41');
    preview.dispose();preview.dispose();
    assert.equal(neck.material,skin);
    assert.equal(skull.material,head);
  });
  for(const garment of ['hoodie','tee','jacket','sneakers']){
    const look = garment==='hoodie' ? {castOutfit:'male-hoodie',drip:{top:'chester-hoodie'}} :
      garment==='tee' ? {castOutfit:'male-hoodie',drip:{top:'808-tee'}} : {castOutfit:'male-suit'};
    const actor=buildStudioCharacter(look);
    withDocument(()=>{
      const uppers=garment==='sneakers' ? ['left','right'].map(side=>actor.getObjectByName('garment-shoe-upper-'+side)) : [];
      const original=uppers.map(mesh=>mesh.material);
      const preview=applyHumanPhotoPreview(actor,{artwork:{canvas:mockCanvas(),garment}});
      assert.equal(preview.artworkApplied,true,garment);
      uppers.forEach((mesh,index)=>{assert.notEqual(mesh.material,original[index]);assert.ok(mesh.material.map);});
      preview.dispose();
      uppers.forEach((mesh,index)=>assert.equal(mesh.material,original[index]));
    });
  }
  assert.equal(applyHumanPhotoPreview(null,{}).faceApplied,false);
});
