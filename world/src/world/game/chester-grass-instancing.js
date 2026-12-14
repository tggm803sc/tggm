/**
 * Chester-only static grass optimization.
 *
 * 18 decorative grass clumps × 12 individual 4-sided cylinder blades = 216
 * draw submissions in the neighborhood. Keep the original random blade
 * heights, offsets, exact material, rotation, shadow flags and world position.
 *
 * Other plants, traffic, physics and interactive objects are not touched.
 * If the authored clump layout or cylinder contract changes, fail safe by
 * leaving the source geometry unbatched for further review.
 */
import * as THREE from 'three';

const CLUMPS = 18;
const BLADES_PER_CLUMP = 12;
const TOP = 0.012;
const BOTTOM = 0.006;
const SEGMENTS = 4;

export function batchChesterGrassBlades(root,{retainSource=false}={}) {
  if (!root?.isObject3D) return { applied:false, reason:'invalid-scene-root' };
  const clumps = [];
  root.traverse(node => {
    if (node.isGroup && node.name === 'grass-clump') clumps.push(node);
  });
  if (clumps.length !== CLUMPS) {
    return { applied:false, reason:'clump-count-drift', clumps:clumps.length };
  }
  const blades = [];
  let material = null;
  for (const clump of clumps) {
    if (clump.children.length !== BLADES_PER_CLUMP) {
      return { applied:false, reason:'blade-count-drift', clumps:clumps.length };
    }
    for (const blade of clump.children) {
      const geo = blade.geometry;
      const spec = geo?.parameters;
      if (!blade.isMesh || blade.isInstancedMesh || blade.children.length > 0 ||
          blade.userData?.dynamic || geo?.type !== 'CylinderGeometry' ||
          !Number.isFinite(spec?.height) || spec.height <= 0 ||
          spec.radiusTop !== TOP || spec.radiusBottom !== BOTTOM ||
          spec.radialSegments !== SEGMENTS || spec.heightSegments !== 1 ||
          spec.openEnded === true || !blade.castShadow || !blade.receiveShadow ||
          blade.visible === false || blade.renderOrder !== 0 ||
          blade.material?.transparent) {
        return { applied:false, reason:'unsafe-blade-geometry' };
      }
      if (material && blade.material !== material) {
        return { applied:false, reason:'material-mismatch' };
      }
      material = blade.material;
      blades.push({ blade, height:spec.height });
    }
  }
  if (blades.length !== CLUMPS * BLADES_PER_CLUMP || !material) {
    return { applied:false, reason:'incomplete-group' };
  }

  // Original cylinders differ only by height: scale a single height-1
  // cylinder per instance. Geometry vertices/normals then reproduce the
  // original primitive without re-randomizing the authored grass.
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const geo = new THREE.CylinderGeometry(TOP, BOTTOM, 1, SEGMENTS);
  const batch = new THREE.InstancedMesh(geo, material, blades.length);
  batch.name = 'chester-instanced-grass-blades';
  batch.castShadow = true;
  batch.receiveShadow = true;
  batch.userData.chesterGrassBatch = Object.freeze({
    clumps:clumps.length, blades:blades.length, sourceTriangles:blades.length*16,
  });
  const heightScale = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  for (let i = 0; i < blades.length; i++) {
    const { blade, height } = blades[i];
    heightScale.makeScale(1,height,1);
    local.copy(toRoot).multiply(blade.matrixWorld).multiply(heightScale);
    batch.setMatrixAt(i,local);
  }
  batch.instanceMatrix.needsUpdate = true;
  batch.computeBoundingSphere();
  root.add(batch);

  // Production owns and disposes the old geometry, unchanged.
  // QA retains the 216 blades in the SAME scene to compare true A/B rendering.
  if(retainSource===true){
    // QA-only: use the exact same 216 already-authored instance matrices,
    // but partition them into 18 spatially independent culling units.
    // No code in the production path ever allocates these extra batches.
    const perClumpBatches=[];
    const transform=new THREE.Matrix4();
    for(let clumpIndex=0;clumpIndex<CLUMPS;clumpIndex++){
      const part=new THREE.InstancedMesh(geo,material,BLADES_PER_CLUMP);
      part.name='chester-qa-grass-clump-'+String(clumpIndex).padStart(2,'0');
      part.castShadow=batch.castShadow;
      part.receiveShadow=batch.receiveShadow;
      part.frustumCulled=true;
      for(let j=0;j<BLADES_PER_CLUMP;j++){
        batch.getMatrixAt(clumpIndex*BLADES_PER_CLUMP+j,transform);
        part.setMatrixAt(j,transform);
      }
      part.instanceMatrix.needsUpdate=true;
      part.computeBoundingSphere();
      part.visible=false;
      root.add(part);
      perClumpBatches.push(part);
    }
    root.userData.chesterGrassBenchmark={
      blades:blades.map(({blade})=>blade),batch,count:blades.length,
      perClumpBatches,
    };
    setChesterGrassBenchmarkMode(root,'0');
  }else{
    for(const {blade} of blades){
      blade.parent.remove(blade);
      blade.geometry.dispose();
    }
  }
  return {
    applied:true, clumps:clumps.length, blades:blades.length,
    drawCallsAvoided:blades.length-1, instancedDraws:1,
    ...(retainSource===true?{benchmarkOnly:true}:{}),
  };
}

/** QA-only A/B switch; real production scenes cannot invoke this. */
export function setChesterGrassBenchmarkMode(root,mode){
  if(mode!=='0'&&mode!=='1'&&mode!=='2')throw Error('chester_benchmark_invalid_toggle');
  const fixture=root?.userData?.chesterGrassBenchmark;
  if(!fixture||fixture.count!==216||fixture.blades.length!==216||
    !fixture.batch?.isInstancedMesh||fixture.batch.count!==216)
    throw Error('chester_benchmark_missing_same_scene_source');
  const parts=fixture.perClumpBatches;
  if(!Array.isArray(parts)||parts.length!==CLUMPS||
    parts.some(part=>!part.isInstancedMesh||part.count!==BLADES_PER_CLUMP))
    throw Error('chester_benchmark_per_clump_fixture_missing');
  fixture.batch.visible=mode==='1';
  for(const blade of fixture.blades)blade.visible=mode==='0';
  for(const part of parts)part.visible=mode==='2';
  fixture.mode=mode;
  return {mode,sourceBlades:fixture.count,instanceCount:fixture.batch.count,
    perClumpBatches:parts.length,perClumpInstances:BLADES_PER_CLUMP,
    sameScene:true,trafficMutation:false,saveMutation:false};
}
