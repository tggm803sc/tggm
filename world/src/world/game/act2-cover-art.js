import * as THREE from 'three';

const palettes = {
  glass: ['#120e31', '#734cfe', '#87e6ff'],
  rail: ['#281328', '#f06669', '#ffd08b'],
  soft: ['#0b242b', '#1cb0a3', '#f6df9a'],
};

function drawCover(ctx, { title, artist, motif }) {
  const [base, bright, highlight] = palettes[motif] ?? palettes.glass;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 192);
  const bloom = ctx.createRadialGradient(420, 103, 8, 420, 103, 125);
  bloom.addColorStop(0, bright);
  bloom.addColorStop(1, base);
  ctx.fillStyle = bloom;
  ctx.fillRect(310, 0, 202, 192);
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 2;
  for (let r = 19; r <= 76; r += 11) {
    ctx.beginPath();
    ctx.ellipse(424, 96, r, r * 0.62, -0.52, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = highlight;
  ctx.fillRect(18, 13, 3, 166);
  ctx.textBaseline = 'middle';
  ctx.font = '700 21px sans-serif';
  ctx.fillText('TGG · #1 SINGLE', 32, 40, 274);
  ctx.fillStyle = '#fff9ed';
  ctx.font = '800 43px sans-serif';
  ctx.fillText(title.toUpperCase(), 32, 96, 296);
  ctx.fillStyle = highlight;
  ctx.font = '700 24px sans-serif';
  ctx.fillText(artist.toUpperCase(), 32, 151, 285);
}

/** One small, shared static texture per scene, no allocation until a chart cover
 * actually runs, no animation, network requests or hot-loop repaint. */
export function createCoverArtLayer(panels) {
  let graphics, previous = null;
  return (cover) => {
    if (!cover) {
      previous = null;
      graphics?.faces.forEach((face) => { face.visible = false; });
      return;
    }
    const key = JSON.stringify([cover.id, cover.title, cover.artist, cover.motif]);
    if (previous === key) return;
    if (!graphics) {
      const canvas = globalThis.document?.createElement('canvas');
      if (!canvas) return;
      canvas.width = 512;
      canvas.height = 192;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
      const faces = panels.map(({ parent, name, at, yaw, width, height }) => {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
        face.name = name;
        face.userData.tggChartCover = true;
        face.position.set(...at);
        face.rotation.y = yaw;
        parent.add(face);
        return face;
      });
      graphics = { ctx, texture, faces };
    }
    drawCover(graphics.ctx, cover);
    graphics.texture.needsUpdate = true;
    for (const face of graphics.faces) {
      face.visible = true;
      face.userData.tggSignText = `TGG · #1 SINGLE · ${cover.title} · ${cover.artist}`;
    }
    previous = key;
  };
}
