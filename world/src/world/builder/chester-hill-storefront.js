import * as THREE from 'three';

export const HILL_STOREFRONT_SOURCE = 'https://www.nationalregister.sc.gov/chester/S10817712006/S10817712006BI.pdf';
const STYLES = Object.freeze({
  red: [0x975649, 0x315951], tan: [0xb39163, 0x334963], brown: [0x795047, 0x544536],
});
const finite = (x) => typeof x === 'number' && Number.isFinite(x);

/** Original typology study, no surveyed geometry. Local storefront fronts face +Z. */
export function buildHillStorefront({ variant = 'red', x = 0, z = 0, heading = 0 } = {}) {
  if (!Object.hasOwn(STYLES, variant) || ![x, z, heading].every(finite)) throw new TypeError('Invalid storefront placement');
  const [brick, trim] = STYLES[variant];
  const root = new THREE.Group();
  root.name = 'inspired-hill-storefront-' + variant;
  root.position.set(x, 0, z);
  root.rotation.y = heading;
  root.userData = { status: 'historically-inspired-not-surveyed', source: HILL_STOREFRONT_SOURCE, localFront: '+Z' };
  const mat = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  const masonry = mat(brick), wood = mat(trim), stone = mat(0xa89880), glass = mat(0x4c626c, 0.24), sign = mat(0xd4bf90);
  function add(name, w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.name = name;
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }
  add('brick-shell', 5.8, 6.1, 4.6, 0, 3.05, -2.3, masonry);
  add('stone-sill-course', 5.9, 0.16, 0.22, 0, 0.18, 0.08, stone);
  add('shopfront-frame', 5.16, 2.42, 0.16, 0, 1.48, 0.10, wood);
  for (const side of [-1,1]) {
    add('display-glazing', 1.73, 1.51, 0.08, side*1.51, 1.42, 0.22, glass);
    add('transom', 1.73, 0.26, 0.08, side*1.51, 2.38, 0.22, glass);
  }
  add('central-door', 0.92, 2.05, 0.08, 0, 1.27, 0.22, glass);
  add('sign-band', 4.9, 0.42, 0.18, 0, 2.93, 0.13, sign);
  for (const bay of [-1.65,0,1.65]) {
    add('upper-sash', 0.72, 1.3, 0.10, bay, 4.42, 0.10, glass);
    add('sash-lintel', 0.90, 0.12, 0.19, bay, 5.13, 0.12, stone);
    add('sash-sill', 0.90, 0.10, 0.20, bay, 3.7, 0.12, stone);
  }
  add('lower-cornice', 5.9, 0.15, 0.22, 0, 5.68, 0.08, masonry);
  add('parapet-cap', 6.0, 0.16, 0.27, 0, 6.0, 0.1, stone);
  return root;
}

export function buildHillStorefrontStudy() {
  const scene = new THREE.Group();
  // Illustrative only: not real parcels or a reconstruction of The Hill plaza.
  scene.add(buildHillStorefront({variant:'red',x:-6.65,heading:-0.12}),
    buildHillStorefront({variant:'tan'}), buildHillStorefront({variant:'brown',x:6.65,heading:0.12}));
  return scene;
}
