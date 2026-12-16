import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';

export const MODEL_KINDS = Object.freeze(['chair','bench','table']);
export const MODEL_FINISHES = Object.freeze(['walnut','cream','slate']);
const finishColor = Object.freeze({ walnut:0x805438, cream:0xe6d5ae, slate:0x46566b });
const profiles = Object.freeze({
  chair: { width:.48, depth:.50, top:.46, height:.88 },
  bench: { width:1.25, depth:.42, top:.45, height:.45 },
  table: { width:1.2, depth:.72, top:.75, height:.75 },
});

export function generateFurnitureModel({ kind='chair', finish='walnut', compact=false } = {}) {
  if (!MODEL_KINDS.includes(kind) || !MODEL_FINISHES.includes(finish) || typeof compact !== 'boolean')
    throw new Error('Choose a supported furniture type, finish, and size.');
  const p = profiles[kind];
  const width = p.width * (compact ? .85 : 1);
  const depth = p.depth * (compact ? .9 : 1);
  const thickness = .055, leg = .045, legHeight = p.top - thickness;
  const node = new Group();
  node.name = 'TGG ' + kind + ' ' + finish + (compact ? ' compact' : ' standard');
  const topMaterial = new MeshStandardMaterial({ color:new Color(finishColor[finish]), roughness:.72 });
  const legMaterial = new MeshStandardMaterial({ color:0x332923, roughness:.8 });
  const add = (name, w,h,d, x,y,z, material) => {
    const mesh = new Mesh(new BoxGeometry(w,h,d), material);
    mesh.name = name;
    mesh.position.set(x,y,z);
    node.add(mesh);
  };
  add(kind === 'table' ? 'tabletop' : 'seat', width,thickness,depth, 0,p.top-thickness/2,0,topMaterial);
  for (const x of [-1,1]) for (const z of [-1,1])
    add('leg',leg,legHeight,leg,x*(width/2-leg),legHeight/2,z*(depth/2-leg),legMaterial);
  if (kind === 'chair') {
    const height=p.height-p.top;
    add('chair back',width,height,.055,0,p.top+height/2,-depth/2+.0275,topMaterial);
  }
  node.userData = { recipeVersion:1, kind, finish, compact, units:'meters',
    footprintM:{width,depth}, heightM:p.height, originalTggGeometry:true };
  return node;
}

export function disposeFurnitureModel(node) {
  const materials = new Set();
  node.traverse(part => {
    if (!part.isMesh) return;
    part.geometry.dispose();
    materials.add(part.material);
  });
  for (const material of materials) material.dispose();
}
