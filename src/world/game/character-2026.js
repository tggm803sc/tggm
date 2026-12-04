/**
 * Studio 2026 — the player character builder.
 *
 * A parametric human assembled from sculpted geometry rather than a low-poly
 * kit: a deformed skull with brow, cheek, jaw and socket shapes, separate nose
 * bridge/tip/ala, lidded eyes with iris and pupil, lips, ears, layered hair and
 * clothing cut for the same body. Every look is still parameters, so the same
 * profile rebuilds the same person in the creator, the street, a venue and the
 * van.
 *
 * Honest scope: this is a stylised-realistic human built from geometry and PBR
 * materials. It is not a photogrammetry scan and is not presented as photoreal.
 * The authored Quaternius outfits remain in the project as NPC and distant-crowd
 * LOD; the player is this figure.
 */
import * as THREE from 'three';
import {
  avatarOutfitId,
  resolveAvatarPalette,
  resolveFaceExpression,
  resolveFaceRig,
} from '../avatar-config.js';

import { STUDIO_APPEARANCE } from "../avatar-config.js";

/** One shared option list with the save layer; ids cannot drift. */
export const STUDIO_2026 = { id: "studio-2026", label: "Studio 2026", ...STUDIO_APPEARANCE };

const FACE_PRESETS = {
  oval: { width: 1, depth: 1, jaw: 0.18, chin: 1, cheek: 0.1, brow: 1, socket: 1, forehead: 0.2 },
  angular: { width: 1.02, depth: 1.02, jaw: 0.34, chin: 1.15, cheek: 0.22, brow: 1.25, socket: 1.15, forehead: 0.1 },
  round: { width: 1.07, depth: 1.04, jaw: 0.04, chin: 0.8, cheek: 0.28, brow: 0.8, socket: 0.85, forehead: 0.35 },
  long: { width: 0.94, depth: 0.98, jaw: 0.22, chin: 1.05, cheek: 0.08, brow: 1.05, socket: 1, forehead: 0.05 },
  square: { width: 1.06, depth: 1.03, jaw: 0.4, chin: 1.2, cheek: 0.16, brow: 1.2, socket: 1.05, forehead: 0.15 },
};

const FINISH = {
  matte: { roughness: 0.74, sheen: 0.06, clearcoat: 0.02 },
  satin: { roughness: 0.56, sheen: 0.2, clearcoat: 0.06 },
  glow: { roughness: 0.46, sheen: 0.32, clearcoat: 0.1 },
};

const HAIR_STYLE = {
  crop: 'short',
  fade: 'fade',
  curls: 'curls',
  locs: 'locs',
  bun: 'bun',
  waves: 'waves',
  bald: 'none',
};

const rngFrom = (seedText) => {
  let seed = 2166136261;
  for (let i = 0; i < String(seedText).length; i += 1) {
    seed ^= String(seedText).charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  return () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const gauss = (x, width) => Math.exp(-(x * x) / (2 * width * width));

/** Mix two hex colours; used for lip, skin and hair tone variation. */
export function mixColor(a, b, t) {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  return `#${ca.lerp(cb, clamp(t, 0, 1)).getHexString()}`;
}

function studioMaterial(color, options = {}) {
  // Cloth reads as fabric rather than painted plastic when it has a sheen
  // lobe and picks up the studio environment; a plain StandardMaterial under
  // three lights looked flat next to the licensed GLB bodies.
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.78,
    metalness: 0.02,
    sheen: 0.18,
    sheenRoughness: 0.9,
    sheenColor: new THREE.Color('#ffffff'),
    envMapIntensity: 0.85,
    ...options,
  });
}

/**
 * Deform a sphere into a skull. Everything is in metres: the head is roughly
 * 13% of body height (a real human head is 1/7.5 of standing height).
 */
function buildHeadGeometry({ headW, headH, headD, face, rig, detail = 64 }) {
  const geometry = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.8));
  const position = geometry.attributes.position;
  const halfW = headW / 2;
  const halfH = headH / 2;
  const halfD = headD / 2;
  for (let i = 0; i < position.count; i += 1) {
    let x = position.getX(i) * halfW;
    let y = position.getY(i) * halfH;
    let z = position.getZ(i) * halfD;
    const nx = x / halfW;
    const ny = y / halfH;
    const front = clamp((z / halfD + 0.15) / 0.9, 0, 1);

    // Jaw and chin: narrow the lower third, project the chin forward.
    const jaw = ny < 0 ? Math.pow(clamp(-ny / 0.95, 0, 1), 1.35) : 0;
    x *= 1 - jaw * face.jaw * (rig?.jawWidth || 1);
    z *= 1 - jaw * 0.06;
    z += front * jaw * face.chin * 0.008;

    // Cheekbones and temples.
    x *= 1 + face.cheek * (rig?.cheek || 1) * gauss(ny + 0.08, 0.18) * (0.55 + front * 0.45);
    x *= 1 - 0.035 * gauss(ny - 0.52, 0.16);

    // Brow ridge and eye sockets.
    z += front * face.brow * 0.0085 * gauss(ny - 0.3, 0.075);
    const socketX = Math.abs(nx) - 0.42;
    z -= front * face.socket * 0.0105 * gauss(socketX, 0.16) * gauss(ny - 0.14, 0.1);

    // Forehead slope and the flat plane above the brows.
    if (ny > 0.36) z *= 1 - face.forehead * 0.09 * ((ny - 0.36) / 0.64);
    z *= 1 + 0.018 * gauss(ny - 0.02, 0.3) * front;

    // Slight occipital bulge, so the back of the head is not spherical.
    if (z < 0) z *= 1.035;

    position.setXYZ(i, x, y, z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function addMesh(group, geometry, material, position, { shadow = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  if (position) mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  group.add(mesh);
  return mesh;
}

/** A curved tube for a brow or a strand of hair. */
function curveTube(points, radius, material, segments = 12, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, radial, false), material);
}

function buildEye({ side, eyeColors, skinMat, headW, headD, spacing = 1, size = 1 }) {
  const eye = new THREE.Group();
  const r = headW * 0.072 * size;
  const x = side * headW * 0.228 * spacing;
  const y = headW * 0.02;
  eye.position.set(x, y, headD * 0.43);

  const sclera = new THREE.Mesh(
    new THREE.SphereGeometry(r, 20, 16),
    new THREE.MeshPhysicalMaterial({
      color: '#cfc8bc',
      roughness: 0.18,
      metalness: 0,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
    }),
  );
  sclera.scale.set(1, 0.82, 0.62);
  eye.add(sclera);

  const iris = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.0016, 20),
    new THREE.MeshStandardMaterial({
      color: eyeColors,
      roughness: 0.28,
      metalness: 0.02,
      emissive: eyeColors,
      emissiveIntensity: 0.06,
    }),
  );
  iris.rotation.x = Math.PI / 2;
  iris.position.z = r * 0.66;
  eye.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.CylinderGeometry(r * 0.21, r * 0.21, 0.0018, 16),
    new THREE.MeshBasicMaterial({ color: '#05060a' }),
  );
  pupil.rotation.x = Math.PI / 2;
  pupil.position.z = r * 0.675;
  eye.add(pupil);

  // A wet highlight, not a lamp: one tiny low-opacity bead.
  const glint = new THREE.Mesh(
    new THREE.SphereGeometry(r * 0.075, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }),
  );
  glint.position.set(-side * r * 0.14, r * 0.16, r * 0.69);
  eye.add(glint);

  // Upper and lower lids follow the eyeball, so the eye is set into a face
  // rather than glued on top of one.
  const lidGeo = new THREE.SphereGeometry(r * 1.18, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const upper = new THREE.Mesh(lidGeo, skinMat);
  upper.scale.set(1, 0.9, 0.72);
  upper.rotation.x = -0.64;
  upper.position.y = r * 0.18;
  eye.add(upper);

  const lower = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.12, 18, 8, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32),
    skinMat,
  );
  lower.scale.set(1, 0.86, 0.7);
  lower.rotation.x = 0.24;
  lower.position.y = -r * 0.24;
  eye.add(lower);

  // Lid crease and lash line give the eye an expression even at rest.
  const lash = curveTube(
    [
      [-r * 1.02, r * 0.24, r * 0.5],
      [-r * 0.4, r * 0.58, r * 0.58],
      [r * 0.42, r * 0.52, r * 0.58],
      [r * 1.02, r * 0.18, r * 0.5],
    ],
    r * 0.032,
    new THREE.MeshStandardMaterial({ color: '#231711', roughness: 0.8 }),
    10,
    5,
  );
  eye.add(lash);

  eye.userData.lids = { upper, lower };
  return eye;
}

function buildHead(params, materials) {
  const { headW, headH, headD, face, faceRig, hairStyle, hairColor, eyeColor, brow, facialHair, seed } = params;
  const group = new THREE.Group();
  group.name = 'studio-head';
  const skin = materials.skin;

  const skull = new THREE.Mesh(buildHeadGeometry({ headW, headH, headD, face, rig: faceRig }), skin);
  skull.castShadow = true;
  skull.receiveShadow = true;
  group.add(skull);

  // Nose: bridge, tip, wings and two nostril shadows.
  const noseBridge = new THREE.Mesh(
    new THREE.ConeGeometry(headW * 0.06, headH * 0.18, 8),
    skin,
  );
  noseBridge.position.set(0, -headH * 0.06 * faceRig.noseLength, headD * 0.462);
  noseBridge.scale.z = 0.78;
  noseBridge.scale.y = faceRig.noseLength;
  noseBridge.rotation.x = 0.08;
  noseBridge.castShadow = true;
  group.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.042, 14, 12), skin);
  noseTip.scale.set(1.1, 0.8, 0.9);
  noseTip.position.set(0, -headH * 0.14 * faceRig.noseLength, headD * 0.49);
  group.add(noseTip);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.035, 10, 8), skin);
    wing.scale.set(1, 0.62, 0.9);
    wing.position.set(side * headW * 0.052, -headH * 0.14 * faceRig.noseLength, headD * 0.485);
    group.add(wing);
    const nostril = new THREE.Mesh(
      new THREE.SphereGeometry(headW * 0.016, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#3a241c', roughness: 0.9 }),
    );
    nostril.scale.set(1, 0.5, 0.5);
    nostril.position.set(side * headW * 0.043, -headH * 0.155 * faceRig.noseLength, headD * 0.496);
    group.add(nostril);
  });

  // Lips: two curved volumes, slightly parted, with a dark mouth line.
  const lipTone = new THREE.MeshStandardMaterial({
    color: mixColor(materials.skinColor, '#7a3a34', 0.18),
    roughness: 0.48,
    metalness: 0,
  });
  const jawPivot = new THREE.Group();
  jawPivot.name = 'studio-jaw';
  jawPivot.position.set(0, -headH * 0.18, 0);
  group.add(jawPivot);
  const upperLip = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.125, 18, 8), lipTone);
  upperLip.scale.set(faceRig.mouthWidth, 0.26, 0.28);
  upperLip.position.set(0, -headH * 0.205, headD * 0.457);
  group.add(upperLip);
  const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.112, 16, 8), lipTone);
  lowerLip.scale.set(faceRig.mouthWidth, 0.28, 0.3);
  lowerLip.position.set(0, -headH * 0.065, headD * 0.453);
  jawPivot.add(lowerLip);
  const mouthLine = new THREE.Mesh(
    new THREE.BoxGeometry(headW * 0.2 * faceRig.mouthWidth, headH * 0.007, headH * 0.01),
    new THREE.MeshStandardMaterial({ color: '#3a1a18', roughness: 0.9 }),
  );
  mouthLine.position.set(0, -headH * 0.046, headD * 0.47);
  jawPivot.add(mouthLine);
  // Rest handles are kept for the pivot-based talk/expression rig.
  lowerLip.userData.restY = lowerLip.position.y;
  upperLip.userData.restY = upperLip.position.y;
  mouthLine.userData.restScaleY = mouthLine.scale.y;
  upperLip.userData.baseScaleX = upperLip.scale.x;
  lowerLip.userData.baseScaleX = lowerLip.scale.x;
  mouthLine.userData.baseScaleX = mouthLine.scale.x;

  // Ears: a flattened shell with a helix and a shadowed concha.
  [-1, 1].forEach((side) => {
    const ear = new THREE.Group();
    ear.position.set(side * headW * 0.475, -headH * 0.01, -headD * 0.03);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(headH * 0.095, 14, 12), skin);
    shell.scale.set(0.34, 1, 0.72);
    ear.add(shell);
    const helix = new THREE.Mesh(
      new THREE.TorusGeometry(headH * 0.064, headH * 0.013, 6, 16, Math.PI * 1.55),
      skin,
    );
    helix.rotation.set(0, Math.PI / 2, -0.4);
    helix.position.x = side * 0.005;
    ear.add(helix);
    const concha = new THREE.Mesh(
      new THREE.SphereGeometry(headH * 0.043, 8, 8),
      new THREE.MeshStandardMaterial({ color: mixColor(materials.skinColor, '#3a1c16', 0.16), roughness: 0.8 }),
    );
    concha.scale.set(0.16, 0.8, 0.6);
    concha.position.x = side * 0.006;
    ear.add(concha);
    group.add(ear);
  });

  // Eyes and brows.
  const eyeParts = [];
  const browMeshes = [];
  [-1, 1].forEach((side) => {
    const eye = buildEye({
      side,
      eyeColors: eyeColor,
      skinMat: skin,
      headW,
      headD,
      spacing: faceRig.eyeSpacing,
      size: faceRig.eyeSize,
    });
    eye.userData.side = side;
    eye.userData.baseX = eye.position.x;
    eye.userData.baseY = eye.position.y;
    eye.userData.lids.upper.userData.restX = eye.userData.lids.upper.rotation.x;
    eye.userData.lids.lower.userData.restX = eye.userData.lids.lower.rotation.x;
    group.add(eye);
    eyeParts.push(eye);
    const arch = brow.arch;
    const browY = headH * 0.155;
    const browPoints = [
      [side * headW * 0.085, browY - headH * 0.005, headD * 0.465],
      [side * headW * 0.2, browY + headH * (0.018 + arch * 0.03), headD * 0.482],
      [side * headW * 0.33, browY + headH * (0.012 + arch * 0.012), headD * 0.462],
      [side * headW * 0.43, browY - headH * 0.012, headD * 0.42],
    ];
    const browMesh = curveTube(browPoints, headH * 0.011 * brow.thick, materials.hair, 14, 6);
    browMesh.userData.baseY = browMesh.position.y;
    browMesh.userData.side = side;
    group.add(browMesh);
    browMeshes.push(browMesh);
  });

  // Hair: a fitted cap plus real strands. No single sphere helmet.
  const hairGroup = new THREE.Group();
  hairGroup.name = 'studio-hair';
  const style = HAIR_STYLE[hairStyle] || 'short';
  if (style !== 'none') {
    const capTheta = (style === 'fade' ? Math.PI * 0.35 : style === 'short' ? Math.PI * 0.38 : Math.PI * 0.42) + faceRig.hairline * 0.12;
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(headW * 0.5 * 1.035, 32, 18, 0, Math.PI * 2, 0, capTheta),
      materials.hair,
    );
    cap.scale.set(1.02, (headH / headW) * 1.02, 1.04);
    cap.position.y = headH * 0.02;
    cap.castShadow = true;
    hairGroup.add(cap);

    // Back and sides.
    const back = new THREE.Mesh(
      new THREE.SphereGeometry(headW * 0.5 * 1.03, 32, 18, Math.PI * 0.28, Math.PI * 1.44, Math.PI * 0.22, Math.PI * 0.48),
      materials.hair,
    );
    back.scale.set(1.02, (headH / headW) * 1.01, 1.03);
    back.position.y = headH * 0.01;
    back.castShadow = true;
    hairGroup.add(back);

    if (style === 'short' || style === 'fade') {
      [-1, 1].forEach((side) => {
        const burn = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.028, headH * 0.075, headW * 0.02), materials.hair);
        burn.position.set(side * headW * 0.47, -headH * 0.05, headD * 0.12);
        hairGroup.add(burn);
      });
    }
    if (style === 'short' || style === 'fade') {
      // A broken fringe hides the hard sphere edge and gives the hairline a
      // temple-to-temple shape instead of a bowl cut.
      const fringeGeo = new THREE.SphereGeometry(1, 8, 6);
      for (let i = 0; i < 13; i += 1) {
        const t = (i / 12) * 2 - 1;
        const fringe = new THREE.Mesh(fringeGeo, materials.hair);
        fringe.scale.set(headW * 0.045, headH * (0.028 - Math.abs(t) * 0.008), headW * 0.028);
        fringe.position.set(
          t * headW * 0.4,
          headH * (0.145 - Math.abs(t) * 0.045),
          headD * (0.335 - t * t * 0.055),
        );
        fringe.rotation.z = t * 0.24;
        hairGroup.add(fringe);
      }
    }
    const random = rngFrom(`${seed}:hair`);
    const strandCount = style === 'curls' ? 120 : style === 'locs' ? 46 : style === 'waves' ? 74 : 64;
    const strandGeo = new THREE.SphereGeometry(1, 6, 5);
    const highlights = [];
    for (let i = 0; i < strandCount; i += 1) {
      const theta = (i / strandCount) * Math.PI * 1.75 + 0.2;
      const phi = random() * Math.PI * 0.44 - 0.02;
      const radius = headW * 0.5;
      const px = Math.cos(theta) * Math.sin(phi) * radius * (0.94 + random() * 0.1);
      const pz = Math.sin(theta) * Math.sin(phi) * radius * (0.94 + random() * 0.1);
      const py = Math.cos(phi) * headH * 0.52;
      const clump = new THREE.Mesh(strandGeo, materials.hairHighlight);
      if (style === 'locs') {
        clump.scale.set(headW * 0.022, headH * (0.1 + random() * 0.13), headW * 0.022);
        clump.position.set(px * 1.02, py - headH * 0.16, pz * 1.02);
        clump.rotation.z = px > 0 ? -0.18 : 0.18;
      } else if (style === 'curls') {
        const s = headW * (0.032 + random() * 0.018);
        clump.scale.set(s, s * 0.82, s);
        clump.position.set(px * 1.06, py + headH * 0.01, pz * 1.06);
      } else if (style === 'waves') {
        clump.scale.set(headW * 0.05, headH * 0.09, headW * 0.035);
        clump.position.set(px * 1.03, py - headH * 0.02, pz * 1.03);
        clump.rotation.z = 0.5;
      } else {
        clump.scale.set(headW * (0.022 + random() * 0.008), headH * (0.022 + random() * 0.018), headW * 0.026);
        clump.position.set(px * 1.03, py, pz * 1.03);
        clump.rotation.y = theta;
      }
      highlights.push(clump);
    }
    highlights.forEach((mesh) => hairGroup.add(mesh));

    if (style === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.23, 18, 14), materials.hair);
      bun.scale.set(1, 0.95, 1);
      bun.position.set(0, headH * 0.24, -headD * 0.36);
      bun.castShadow = true;
      hairGroup.add(bun);
    }
    if (style === 'locs') {
      // Long locs fall past the jaw instead of stopping at the skull.
      for (let i = 0; i < 9; i += 1) {
        const t = (i / 8) * Math.PI - Math.PI / 2;
        const lock = new THREE.Mesh(new THREE.CapsuleGeometry(headW * 0.022, headH * 0.3, 4, 6), materials.hair);
        lock.position.set(Math.sin(t) * headW * 0.46, -headH * 0.26, Math.cos(t) * -headD * 0.34);
        lock.rotation.z = Math.sin(t) * 0.12;
        hairGroup.add(lock);
      }
    }
  }
  group.add(hairGroup);

  // Facial hair sits on the jaw, not on the lips.
  if (facialHair !== 'clean') {
    const beardColor = new THREE.MeshStandardMaterial({
      color: mixColor(materials.hairColor, materials.skinColor, 0.18),
      roughness: 0.86,
      metalness: 0.02,
      transparent: true,
      opacity: facialHair === 'stubble' ? 0.32 : 0.92,
    });
    if (facialHair === 'stubble' || facialHair === 'beard') {
      const jawShell = new THREE.Mesh(
        new THREE.SphereGeometry(headW * 0.5, 24, 16, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.3),
        beardColor,
      );
      jawShell.scale.set(1.015, 1.02, 1.015);
      jawShell.position.y = -headH * 0.035;
      group.add(jawShell);
    }
    if (facialHair === 'beard' || facialHair === 'goatee') {
      const chin = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.16, 14, 10), beardColor);
      chin.scale.set(1.1, 0.55, 0.7);
      chin.position.set(0, -headH * 0.16, headD * 0.36);
      jawPivot.add(chin);
    }
    if (facialHair === 'beard' || facialHair === 'goatee') {
      const moustache = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.12, 14, 8), beardColor);
      moustache.scale.set(1, 0.26, 0.5);
      moustache.position.set(0, -headH * 0.185, headD * 0.428);
      group.add(moustache);
    }
  }

  group.userData.eyes = eyeParts;
  group.userData.mouth = { upperLip, lowerLip, mouthLine };
  group.userData.face = {
    jawPivot,
    eyes: eyeParts,
    brows: browMeshes,
    lids: eyeParts.map((eye) => eye.userData.lids),
    mouth: { upperLip, lowerLip, mouthLine },
  };
  return group;
}

function buildTorso({ H, build, torsoLength, shoulderW, hipW, clothing, materials, sex }) {
  const torso = new THREE.Group();
  torso.name = 'studio-torso';
  const half = torsoLength / 2;
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(hipW * 0.52, hipW * 0.56, torsoLength * 0.12, 32), clothing.jacket);
  hem.position.y = -half * 0.92;
  hem.scale.z = sex === 'female' ? 0.64 : 0.68;
  torso.add(hem);
  // A lathe profile makes a ribcage-to-waist-to-hip silhouette. Scale z for an
  // elliptical body rather than a cylinder.
  const profile = [
    [hipW * 0.52, -half],
    [hipW * 0.55, -half * 0.72],
    [hipW * 0.5, -half * 0.35],
    [hipW * 0.46, 0],
    [hipW * 0.5, half * 0.32],
    [shoulderW * 0.5, half * 0.72],
    [shoulderW * 0.46, half * 0.94],
    [shoulderW * 0.3, half],
  ];
  const bodyGeo = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    44,
  );
  const body = new THREE.Mesh(bodyGeo, clothing.shirt);
  body.scale.z = sex === 'female' ? 0.62 : 0.66;
  body.castShadow = true;
  body.receiveShadow = true;
  torso.add(body);

  // Round deltoid caps close the shoulder line. Without them the profile ends
  // in a hard corner and the figure reads as a blocky mannequin.
  [-1, 1].forEach((side) => {
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(shoulderW * 0.19, 22, 16), clothing.sleeve);
    deltoid.scale.set(1, 0.88, 0.94);
    deltoid.position.set(side * shoulderW * 0.4, half * 0.84, 0);
    deltoid.castShadow = true;
    deltoid.receiveShadow = true;
    torso.add(deltoid);
  });

  if (clothing.kind === 'suit' || clothing.kind === 'punk') {
    // Jacket shell over the shirt, open at the front with two lapels.
    const jacketProfile = profile.map(([r, y]) => new THREE.Vector2(r * 1.035, y));
    const jacket = new THREE.Mesh(new THREE.LatheGeometry(jacketProfile, 44), clothing.jacket);
    jacket.scale.z = (sex === 'female' ? 0.62 : 0.66) * 1.04;
    jacket.castShadow = true;
    torso.add(jacket);
    const shirtShape = new THREE.Shape();
    const shirtHalf = shoulderW * 0.082;
    const shirtHeight = torsoLength * 0.36;
    shirtShape.moveTo(-shirtHalf, shirtHeight / 2);
    shirtShape.lineTo(shirtHalf, shirtHeight / 2);
    shirtShape.lineTo(shirtHalf * 0.32, -shirtHeight / 2);
    shirtShape.lineTo(-shirtHalf * 0.32, -shirtHeight / 2);
    shirtShape.closePath();
    const shirtV = new THREE.Mesh(new THREE.ShapeGeometry(shirtShape), clothing.shirt);
    shirtV.position.set(0, half * 0.58, shoulderW * 0.312);
    torso.add(shirtV);
    if (clothing.kind === 'suit') {
      for (let i = 0; i < 2; i += 1) {
        const button = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10), clothing.accent);
        button.rotation.x = Math.PI / 2;
        button.position.set(0, half * 0.18 - i * 0.085, shoulderW * 0.315);
        torso.add(button);
      }
    }
    if (clothing.kind === 'suit') {
      const knot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.034, 0.012), clothing.tie);
      knot.position.set(0, half * 0.57, shoulderW * 0.318);
      torso.add(knot);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.036, torsoLength * 0.34, 0.008), clothing.tie);
      tie.position.set(0, half * 0.3, shoulderW * 0.318);
      torso.add(tie);
    }
  } else if (clothing.kind === 'hoodie') {
    const hood = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderW * 0.2, shoulderW * 0.085, 10, 24, Math.PI * 1.4),
      clothing.jacket,
    );
    hood.rotation.set(Math.PI / 2, 0, Math.PI * 0.8);
    hood.position.set(0, half * 0.9, -shoulderW * 0.09);
    torso.add(hood);
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(shoulderW * 0.34, torsoLength * 0.22, 0.02), clothing.jacket);
    pocket.position.set(0, -half * 0.56, shoulderW * 0.31);
    torso.add(pocket);
    [-1, 1].forEach((side) => {
      const string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, torsoLength * 0.22, 6), clothing.accent);
      string.position.set(side * shoulderW * 0.1, half * 0.58, shoulderW * 0.3);
      torso.add(string);
    });
  }

  // Collar and waistband.
  const collar = new THREE.Mesh(new THREE.TorusGeometry(shoulderW * 0.14, shoulderW * 0.036, 10, 30), clothing.kind === 'suit' ? clothing.shirt : clothing.accent);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = half * 0.96;
  torso.add(collar);
  const waistband = new THREE.Mesh(new THREE.TorusGeometry(hipW * 0.5, 0.012, 10, 36), clothing.waist);
  waistband.rotation.x = Math.PI / 2;
  waistband.scale.z = 0.66;
  waistband.position.y = -half * 0.92;
  torso.add(waistband);
  return { torso, body };
}

function buildArm({ side, H, build, shoulderW, armLength, sleeve, skin, handMat, clothing }) {
  const upperLength = armLength * 0.52;
  const foreLength = armLength * 0.34;
  const shoulder = new THREE.Group();
  shoulder.position.set(side * shoulderW * 0.48, 0, 0);
  shoulder.rotation.z = side * 0.06;

  const cap = new THREE.Mesh(new THREE.SphereGeometry(H * 0.03 * build, 22, 16), sleeve);
  cap.scale.set(1.12, 0.72, 0.9);
  shoulder.add(cap);
  // Tapered cylinders instead of capsules: an arm narrows from deltoid to
  // elbow and wrist, and a constant-radius tube is what reads as a toy.
  const upper = new THREE.Mesh(
    new THREE.CylinderGeometry(H * 0.03 * build, H * 0.024 * build, upperLength, 24, 1),
    sleeve,
  );
  upper.position.y = -upperLength / 2;
  upper.castShadow = true;
  shoulder.add(upper);

  const elbow = new THREE.Group();
  elbow.position.y = -upperLength;
  shoulder.add(elbow);
  const joint = new THREE.Mesh(new THREE.SphereGeometry(H * 0.024 * build, 18, 14), sleeve);
  elbow.add(joint);

  const fore = new THREE.Mesh(
    new THREE.CylinderGeometry(H * 0.022 * build, H * 0.016 * build, foreLength, 22, 1),
    sleeve === clothing.sleeve ? clothing.sleeve : sleeve,
  );
  fore.position.y = -foreLength / 2;
  elbow.add(fore);

  const wrist = new THREE.Group();
  wrist.name = `studio-wrist-${side < 0 ? 'L' : 'R'}`;
  wrist.position.y = -foreLength;
  elbow.add(wrist);

  const palm = new THREE.Mesh(new THREE.SphereGeometry(H * 0.026, 18, 14), skin);
  palm.name = `studio-palm-${side < 0 ? 'L' : 'R'}`;
  palm.scale.set(0.78, 1.15, 0.42);
  palm.position.y = -H * 0.022;
  wrist.add(palm);
  // Fingers: four grouped capsules and an opposed thumb. Enough to read as a
  // hand instead of a mitten, cheap enough for one player.
  for (let i = 0; i < 4; i += 1) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(H * 0.0062, H * 0.038, 6, 10), skin);
    finger.position.set((i - 1.5) * H * 0.0115, -H * 0.063, 0.002);
    finger.rotation.z = (i - 1.5) * 0.02;
    wrist.add(finger);
  }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(H * 0.007, H * 0.026, 6, 10), skin);
  thumb.position.set(side * H * 0.02, -H * 0.032, H * 0.006);
  thumb.rotation.z = side * -0.7;
  wrist.add(thumb);

  const cuff = new THREE.Mesh(new THREE.TorusGeometry(H * 0.023 * build, 0.005, 6, 14), handMat);
  cuff.rotation.x = Math.PI / 2;
  wrist.add(cuff);
  return { shoulder, elbow, wrist, palm };
}

function buildLeg({ side, H, build, hipW, legLength, clothing, skin, shoeMat }) {
  const thighLength = legLength * 0.5;
  const shinLength = legLength * 0.46;
  const hip = new THREE.Group();
  hip.position.set(side * hipW * 0.29, legLength, 0);

  const thigh = new THREE.Mesh(
    new THREE.CylinderGeometry(H * 0.052 * build, H * 0.038 * build, thighLength, 24, 1),
    clothing.trousers,
  );
  thigh.position.y = -thighLength / 2;
  thigh.castShadow = true;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.y = -thighLength;
  hip.add(knee);
  const shin = new THREE.Mesh(
    new THREE.CylinderGeometry(H * 0.038 * build, H * 0.022 * build, shinLength, 22, 1),
    clothing.trousers,
  );
  shin.position.y = -shinLength / 2;
  shin.castShadow = true;
  knee.add(shin);
  const kneecap = new THREE.Mesh(new THREE.SphereGeometry(H * 0.036 * build, 20, 14), clothing.trousers);
  kneecap.scale.set(1, 0.85, 0.95);
  kneecap.castShadow = true;
  knee.add(kneecap);
  // Calf swell: straight tubes for legs were the other half of the mannequin
  // read. This keeps the trouser silhouette human without a skinned mesh.
  const calf = new THREE.Mesh(new THREE.SphereGeometry(H * 0.033 * build, 20, 16), clothing.trousers);
  calf.scale.set(0.94, 1.55, 1.02);
  calf.position.set(0, -shinLength * 0.3, -H * 0.004);
  calf.castShadow = true;
  knee.add(calf);

  const ankle = new THREE.Group();
  ankle.position.y = -shinLength;
  knee.add(ankle);

  // Shoe: a sole, a shaped upper and a toe. Boots add a shaft.
  const sole = new THREE.Mesh(new THREE.BoxGeometry(H * 0.076, H * 0.022, H * 0.17), shoeMat);
  sole.position.set(0, -H * 0.016, H * 0.038);
  ankle.add(sole);
  const upper = new THREE.Mesh(new THREE.SphereGeometry(H * 0.044, 26, 18), shoeMat);
  upper.scale.set(1.0, 0.62, 1.72);
  upper.position.set(0, H * 0.002, H * 0.038);
  ankle.add(upper);
  if (clothing.kind === 'punk') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(H * 0.042, H * 0.046, H * 0.12, 12), shoeMat);
    shaft.position.set(0, H * 0.055, -H * 0.005);
    ankle.add(shaft);
  }
  const lace = new THREE.Mesh(new THREE.BoxGeometry(H * 0.028, H * 0.006, H * 0.005), clothing.accent);
  lace.position.set(0, H * 0.02, H * 0.09);
  ankle.add(lace);
  return { hip, knee, ankle };
}

/**
 * Build the player. Returns a group whose `userData.rig` matches the walk-cycle
 * contract used by `animateAvatar`, plus studio handles for expression/blink.
 */
export function buildStudioCharacter(avatar = {}, { scale = 1, detail = 'hero', seed } = {}) {
  const palette = resolveAvatarPalette(avatar);
  const look = palette.studio || {};
  const face = FACE_PRESETS[look.face] || FACE_PRESETS.oval;
  const faceRig = resolveFaceRig(avatar);
  const faceExpression = resolveFaceExpression(avatar);
  const finish = FINISH[look.skinFinish] || FINISH.satin;
  const eyes = STUDIO_2026.eyes.find((entry) => entry.id === look.eyes) || STUDIO_2026.eyes[0];
  const brow = STUDIO_2026.brow.find((entry) => entry.id === look.brow) || STUDIO_2026.brow[0];
  const H = palette.height * scale;
  const build = clamp(palette.build, 0.8, 1.25);
  const sex = String(avatarOutfitId(avatar)).startsWith('female') ? 'female' : 'male';
  const outfitId = avatarOutfitId(avatar);
  const kind = outfitId.includes('suit') ? 'suit' : outfitId.includes('punk') ? 'punk' : 'hoodie';

  const skinColor = palette.skin.color;
  const skin = new THREE.MeshPhysicalMaterial({
    color: skinColor,
    roughness: finish.roughness,
    metalness: 0,
    sheen: finish.sheen,
    sheenColor: new THREE.Color(mixColor(skinColor, '#ff9f80', 0.35)),
    sheenRoughness: 0.6,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: 0.55,
    // A little specular and environment response is what separates skin from
    // clay under the studio lights.
    ior: 1.4,
    specularIntensity: 0.85,
    envMapIntensity: 1.2,
  });
  const hair = new THREE.MeshStandardMaterial({
    color: palette.hairColor.color,
    roughness: 0.52,
    metalness: 0.06,
    envMapIntensity: 1.25,
  });
  const hairHighlight = new THREE.MeshStandardMaterial({
    color: mixColor(palette.hairColor.color, '#ffffff', 0.06),
    roughness: 0.6,
    metalness: 0.03,
  });

  const clothing = {
    kind,
    shirt: studioMaterial(kind === 'suit' ? '#bdb6a8' : palette.outfit.top, { roughness: 0.82 }),
    jacket: studioMaterial(kind === 'suit' ? '#1a1c22' : kind === 'punk' ? '#161419' : palette.outfit.top, { roughness: kind === 'suit' ? 0.62 : 0.9 }),
    jacketEdge: studioMaterial(kind === 'suit' ? mixColor(palette.outfit.top, '#ffffff', 0.14) : palette.outfit.top, { roughness: 0.72 }),
    tie: studioMaterial(kind === 'suit' ? mixColor(palette.accent, '#080b12', 0.55) : palette.accent, { roughness: 0.6 }),
    sleeve: studioMaterial(kind === 'suit' ? '#1a1c22' : kind === 'punk' ? '#161419' : palette.outfit.top, { roughness: 0.72 }),
    trousers: studioMaterial(kind === 'suit' ? '#23262e' : palette.outfit.bottom, { roughness: 0.8 }),
    waist: studioMaterial('#17181d', { roughness: 0.6, metalness: 0.2 }),
    accent: studioMaterial(palette.accent || palette.outfit.accent, {
      roughness: 0.5,
      metalness: 0.35,
      emissive: palette.accent || palette.outfit.accent,
      emissiveIntensity: 0.12,
    }),
  };
  const shoes = studioMaterial(kind === 'suit' ? '#14161c' : palette.outfit.shoes, {
    roughness: kind === 'suit' ? 0.32 : 0.7,
    metalness: kind === 'suit' ? 0.08 : 0.02,
  });

  const group = new THREE.Group();
  group.name = `studio-character-${outfitId}`;
  const root = new THREE.Group();
  root.name = 'studio-rig';
  group.add(root);

  // Proportions. Seven and a half heads is the realistic standing ratio; the
  // authored low-poly figure was closer to six and read as a toy.
  const headH = H * 0.142;
  const headW = headH * (sex === 'female' ? 0.71 : 0.76) * face.width;
  const headD = headH * 0.84 * face.depth;
  const legLength = H * (sex === 'female' ? 0.53 : 0.52);
  const torsoLength = H * 0.295;
  const neckLength = H * 0.03;
  const shoulderW = H * (sex === 'female' ? 0.215 : 0.236) * build;
  const hipW = H * (sex === 'female' ? 0.2 : 0.182) * build;
  const armLength = H * 0.36;

  const torsoParts = buildTorso({
    H,
    build,
    torsoLength,
    shoulderW,
    hipW,
    clothing,
    materials: { skin, hair },
    sex,
  });
  const torsoGroup = torsoParts.torso;
  torsoGroup.position.y = legLength + torsoLength / 2;
  root.add(torsoGroup);

  const legs = [];
  const knees = [];
  [-1, 1].forEach((side) => {
    const leg = buildLeg({ side, H, build, hipW, legLength, clothing, skin, shoeMat: shoes });
    // The hip pivot is already at legLength in world; the torso sits above it.
    leg.hip.position.y = legLength;
    root.add(leg.hip);
    legs.push(leg.hip);
    knees.push(leg.knee);
  });

  const arms = [];
  const elbows = [];
  const wrists = [];
  const palms = [];
  [-1, 1].forEach((side) => {
    const arm = buildArm({
      side,
      H,
      build,
      shoulderW,
      armLength,
      sleeve: clothing.sleeve,
      skin,
      handMat: clothing.accent,
      clothing,
    });
    // Arms hang from the shoulder line, in the torso group's local space.
    arm.shoulder.position.y = torsoLength / 2 - H * 0.015;
    torsoGroup.add(arm.shoulder);
    arms.push(arm.shoulder);
    elbows.push(arm.elbow);
    wrists.push(arm.wrist);
    palms.push(arm.palm);
  });

  // Neck and head.
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(headW * 0.26, headW * 0.31, neckLength * 1.35, 24), skin);
  neck.position.y = legLength + torsoLength + neckLength * 0.35;
  neck.castShadow = true;
  root.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.y = legLength + torsoLength + neckLength + headH * 0.5;
  headGroup.name = 'studio-head-group';
  const head = buildHead(
    {
      headW,
      headH,
      headD,
      face,
      faceRig,
      hairStyle: palette.hair.id,
      hairColor: palette.hairColor.color,
      eyeColor: eyes.color,
      brow,
      facialHair: look.facialHair || 'clean',
      seed: seed || `${avatar.name || 'player'}:${outfitId}`,
    },
    { skin, skinColor, hair, hairHighlight, hairColor: palette.hairColor.color },
  );
  headGroup.add(head);
  root.add(headGroup);

  // Wardrobe accessories.
  if (palette.accessory.id === 'cap') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headW * 0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), clothing.accent);
    cap.position.y = headH * 0.1;
    headGroup.add(cap);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(headW * 0.52, headH * 0.02, headD * 0.34), clothing.accent);
    brim.position.set(0, headH * 0.08, headD * 0.24);
    headGroup.add(brim);
  }
  if (palette.accessory.id === 'glasses') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(headW * 0.62, headH * 0.09, headH * 0.015),
      new THREE.MeshPhysicalMaterial({ color: '#14161b', metalness: 0.7, roughness: 0.18 }),
    );
    frame.position.set(0, headW * 0.02, headD * 0.41);
    headGroup.add(frame);
  }
  if (palette.accessory.id === 'phones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(headW * 0.5, headW * 0.035, 6, 18, Math.PI), clothing.accent);
    band.position.y = headH * 0.16;
    headGroup.add(band);
    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(headW * 0.19, headW * 0.19, headW * 0.08, 14), clothing.accent);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * headW * 0.5, 0, 0);
      headGroup.add(cup);
    });
  }
  if (palette.accessory.id === 'chain') {
    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(shoulderW * 0.2, 0.006, 6, 22),
      new THREE.MeshStandardMaterial({ color: '#e8c76a', metalness: 0.95, roughness: 0.2 }),
    );
    chain.rotation.x = Math.PI / 2.2;
    chain.position.set(0, torsoLength * 0.32, shoulderW * 0.17);
    torsoGroup.add(chain);
  }

  const rig = {
    legs,
    arms,
    knees,
    elbows,
    wrists,
    palms,
    headGroup,
    root,
    torso: torsoParts.body,
    height: H,
    torsoLength,
    legLength,
    studio: {
      head,
      eyes: head.userData.eyes,
      mouth: head.userData.mouth,
      face: head.userData.face,
      blink: 0,
      expression: faceExpression,
      phase: 0,
    },
    faceRig,
  };
  group.userData.rig = rig;
  group.userData.palette = palette;
  group.userData.faceRig = faceRig;
  group.userData.faceExpression = faceExpression;
  group.userData.studio2026 = { outfitId, length: H, face: look.face, eyes: look.eyes, faceRig: true };
  setStudioFace(group, { expression: faceExpression });
  return group;
}

/**
 * The six runtime expressions are combinations of four real pivots: jaw,
 * eyelids, brows and the mouth/lower-lip group. Nothing here is a blendshape
 * or a morphed mesh; it is a small FK face rig on the procedural head.
 */
const EXPRESSION_POSE = {
  neutral: { jaw: 0, brow: 0, browTilt: 0, smile: 0, lid: 0 },
  smile: { jaw: 0.02, brow: 0.07, browTilt: -0.05, smile: 1, lid: 0.16 },
  frown: { jaw: 0, brow: -0.11, browTilt: 0.12, smile: -1, lid: 0.04 },
  surprised: { jaw: 0.38, brow: 0.18, browTilt: 0, smile: 0, lid: -0.04 },
  thinking: { jaw: 0.03, brow: -0.04, browTilt: 0.18, smile: -0.18, lid: 0.08 },
  listen: { jaw: 0.01, brow: 0.1, browTilt: -0.03, smile: 0.22, lid: 0.02 },
};

/**
 * Pose the procedural face from named controls.
 *
 * `jawOpen`, `blink`, `lookX`/`lookY` and `smile` are rig inputs; the preset
 * sets their resting values. Licensed heads have no face handles and return
 * false rather than pretending to animate.
 */
export function setStudioFace(character, {
  expression = 'neutral',
  blink = 0,
  jawOpen,
  lookX = 0,
  lookY = 0,
  smile,
} = {}) {
  const studio = character?.userData?.rig?.studio;
  const face = studio?.face;
  if (!face) return false;
  const preset = EXPRESSION_POSE[expression] || EXPRESSION_POSE.neutral;
  const jaw = Math.max(0, Math.min(0.55, jawOpen == null ? preset.jaw : Number(jawOpen) || 0));
  const lid = Math.max(0, Math.min(1, Math.max(Number(blink) || 0, preset.lid || 0)));
  const mouthSmile = smile == null ? preset.smile : Math.max(-1, Math.min(1, Number(smile) || 0));
  const mouth = face.mouth;

  face.jawPivot.rotation.x = jaw * 0.45;
  face.jawPivot.rotation.z = mouthSmile * 0.008;
  face.eyes.forEach((eye) => {
    eye.rotation.y = Math.max(-1, Math.min(1, Number(lookX) || 0)) * 0.34;
    eye.rotation.x = Math.max(-1, Math.min(1, Number(lookY) || 0)) * 0.22;
  });
  face.lids.forEach((lids) => {
    lids.upper.rotation.x = lids.upper.userData.restX + lid * 0.68;
    lids.lower.rotation.x = lids.lower.userData.restX - lid * 0.16;
  });
  face.brows.forEach((brow) => {
    const side = brow.userData.side || 1;
    brow.position.y = brow.userData.baseY + preset.brow * 0.12;
    brow.rotation.z = preset.browTilt * side;
  });
  mouth.upperLip.rotation.z = mouthSmile * -0.16;
  mouth.lowerLip.rotation.z = mouthSmile * -0.14;
  mouth.mouthLine.rotation.z = mouthSmile * -0.16;
  mouth.upperLip.scale.x = (mouth.upperLip.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  mouth.lowerLip.scale.x = (mouth.lowerLip.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  mouth.mouthLine.scale.x = (mouth.mouthLine.userData.baseScaleX || 1) * (1 + Math.max(0, mouthSmile) * 0.04);
  studio.expression = expression;
  studio.blink = lid;
  return true;
}

/** Change the face's expression without rebuilding the body. */
export function setStudioExpression(character, expression = 'neutral') {
  return setStudioFace(character, { expression });
}

/**
 * A small idle performance layer: periodic blink, a talk jaw cycle and optional
 * gaze. Callers can override the expression while a vehicle or a conversation
 * owns the performance.
 */
export function updateStudioFace(character, {
  time = 0,
  expression = 'neutral',
  talking = false,
  lookX = 0,
  lookY = 0,
} = {}) {
  if (!character?.userData?.rig?.studio?.face) return false;
  const phase = ((Number(time) || 0) % 4.2 + 4.2) % 4.2;
  const blink = phase > 3.88 && phase < 4.12 ? Math.sin(((phase - 3.88) / 0.24) * Math.PI) : 0;
  const jawOpen = talking ? 0.16 + 0.08 * (0.5 + 0.5 * Math.sin((Number(time) || 0) * 10)) : undefined;
  return setStudioFace(character, { expression, blink, jawOpen, lookX, lookY });
}

/** True when a character was built by this module, not the legacy rig. */
export function isStudioCharacter(node) {
  return Boolean(node?.userData?.studio2026);
}
