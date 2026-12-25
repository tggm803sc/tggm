import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshPhysicalMaterial,MeshStandardMaterial} from 'three';
import {paintDraft,applyPaintDraft,paintReviewRecord,STOCK_PAINT,PAINT_SWATCHES,PAINT_VEHICLE,PAINT_FIELDS} from '../game-studio/src/paint-reflection-domain.js';
import {vehicleConfig} from '../src/world/game/vehicle-config.js';
import {PAINTS} from '../src/world/garage.js';
test('draft uses original Horizon finish and actual existing garage swatches',()=>{
 assert.equal(PAINT_VEHICLE,'family-sedan');assert.equal(vehicleConfig(PAINT_VEHICLE).name,'Meridian Horizon');
 assert.equal(STOCK_PAINT.color,vehicleConfig(PAINT_VEHICLE).paint);
 assert.deepEqual(PAINT_SWATCHES,PAINTS);
 assert.equal(STOCK_PAINT.metalness,.66);assert.equal(STOCK_PAINT.roughness,.245);
 assert.deepEqual(paintDraft(),STOCK_PAINT);
});
test('bounded material draft rejects non-finite values and invalid input, no shared mutation',()=>{
 const draft=paintDraft({color:'#ABCDEF',roughness:-9,clearcoat:8,metalness:Infinity,envMapIntensity:9,light:'external',clearcoatRoughness:'1'});
 assert.deepEqual(draft,{...STOCK_PAINT,color:'#abcdef',roughness:.04,clearcoat:1,envMapIntensity:2.5});
 draft.color='#000000';assert.equal(paintDraft().color,STOCK_PAINT.color);
 assert.equal(paintDraft({color:'red'}).color,STOCK_PAINT.color);
});
test('actual physical paint properties change and reset without touching an unrelated material',()=>{
 const mat=new MeshPhysicalMaterial(),trim=new MeshStandardMaterial({color:'#c9d0d6'});
 const input={color:'#6e2a2e',metalness:.9,roughness:.5,clearcoat:.48,clearcoatRoughness:.16,envMapIntensity:2,light:'night'};
 assert.deepEqual(applyPaintDraft(mat,input),input);assert.equal('#'+mat.color.getHexString(),input.color);
 for(const key of Object.keys(PAINT_FIELDS))assert.equal(mat[key],input[key]);
 assert.equal('#'+trim.color.getHexString(),'#c9d0d6');
 assert.throws(()=>applyPaintDraft(trim,input),/physical paint/);
 applyPaintDraft(mat,{});assert.equal('#'+mat.color.getHexString(),STOCK_PAINT.color);
 for(const key of Object.keys(PAINT_FIELDS))assert.equal(mat[key],STOCK_PAINT[key]);
});
test('export is review metadata only and never claims a career write or released vehicle',()=>{
 const r=paintReviewRecord({color:'#2f6f6a'});
 assert.equal(r.schema,'tgg.motors.paint-review.v1');assert.equal(r.vehicle,'family-sedan');
 assert.equal(r.careerWrite,false);assert.equal(r.previewOnly,true);assert.equal(r.requiresReview,true);
 assert.equal(r.draft.color,'#2f6f6a');
});
