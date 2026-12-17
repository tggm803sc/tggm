import * as THREE from 'three';

function makeFace({ name, x, y, z, width, height }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  face.name = name;
  face.position.set(x, y, z);
  face.rotation.y = Math.PI;
  return { face, canvas, context, texture };
}

function paint(face, { title, subtitle, eyebrow }) {
  if (!face) return;
  const { canvas: { width, height }, context, texture } = face;
  context.fillStyle = '#131420';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#e7ad70';
  context.fillRect(0, 0, 11, height);
  context.textBaseline = 'middle';
  context.font = '700 20px sans-serif';
  context.fillText(eyebrow, 30, 35, width - 52);
  context.font = '800 46px sans-serif';
  context.fillStyle = '#fff2dc';
  context.fillText(String(title).toUpperCase(), 30, 96, width - 52);
  context.font = '600 23px sans-serif';
  context.fillStyle = '#e7ad70';
  context.fillText(subtitle, 30, 151, width - 52);
  texture.needsUpdate = true;
}

export function createMogulSignLayer({ root, roof, storefront }) {
  let billboard = null;
  let poster = null;
  let last = null;
  return function setMogulSigns(view) {
    const { leader, latest, rotation = [], reputation } = view || {};
    if (!leader || !latest) {
      last = null;
      if (billboard) billboard.face.visible = false;
      if (poster) poster.face.visible = false;
      return;
    }
    const key = JSON.stringify([leader, latest, rotation.map((row) => row.id), reputation]);
    if (key === last) return;
    last = key;
    if (roof && !billboard) {
      billboard = makeFace({ name: 'mogul-chart-billboard', ...roof });
      if (billboard) root.add(billboard.face);
    }
    if (storefront && !poster) {
      poster = makeFace({ name: 'mogul-release-poster', ...storefront });
      if (poster) root.add(poster.face);
    }
    if (billboard) {
      billboard.face.visible = true;
      paint(billboard, { eyebrow: 'MERIDIAN CHART', title: leader.title, subtitle: `#1 · ${leader.artist.toUpperCase()} · ${reputation} REP` });
    }
    if (poster) {
      poster.face.visible = true;
      const radio = rotation.some((row) => row.id === latest.id);
      paint(poster, { eyebrow: 'CROWN RECORDS · NEW RELEASE', title: latest.title, subtitle: `#${latest.rank} · ${radio ? 'IN 91.7 ROTATION' : 'ON THE MERIDIAN CHART'}` });
    }
  };
}
