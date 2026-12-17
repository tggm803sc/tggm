// Original synthetic clips. This is a game-drawn animation, not external social content.
const PALETTES = {
  chester: ['#241446', '#ca653b', '#ffb76a', '#2c1528', '#dc5148', '#f6c37d'],
  charlotte: ['#17134a', '#17275a', '#95acff', '#10132e', '#816aff', '#3ccece'],
  studio: ['#191331', '#713957', '#ffbd92', '#29192d', '#dc6bad', '#ffad58'],
  director: ['#171828', '#543876', '#f6bb78', '#221a2c', '#bd7fff', '#f393a7'],
};

function rect(ctx, color, x, y, w, h) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function dot(ctx, color, x, y, r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}

function performer(ctx, x, y, scale, phase, shirt) {
  const swing = Math.sin(phase);
  ctx.save();
  ctx.translate(x + swing * 4, y + Math.sin(phase * 2) * 3);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#161425';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, 8);
  ctx.lineTo(-11 + swing * 5, 36);
  ctx.moveTo(8, 8);
  ctx.lineTo(11 - swing * 5, 35);
  ctx.stroke();
  ctx.strokeStyle = '#af6e57';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.lineTo(-19, 3 + swing * 6);
  ctx.moveTo(10, -14);
  ctx.lineTo(19, -10 + swing * 9);
  ctx.stroke();
  rect(ctx, shirt, -11, -22, 22, 35);
  dot(ctx, '#c88b64', 0, -34, 11);
  rect(ctx, '#161425', -13, -43, 27, 5);
  ctx.restore();
}

export function renderGramFrame(ctx, style, progress) {
  const [sky0, sky1, light, dark, primary, secondary] = PALETTES[style] ?? PALETTES.studio;
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  ctx.save();
  ctx.scale(ctx.canvas.width / 416, ctx.canvas.height / 200);
  const sky = ctx.createLinearGradient(0, 0, 0, 200);
  sky.addColorStop(0, sky0);
  sky.addColorStop(1, sky1);
  rect(ctx, sky, 0, 0, 416, 200);
  if (style === 'director') {
    rect(ctx, dark, 139, 49, 138, 111);
    rect(ctx, primary, 143, 67, 130, 83);
    for (let i = 0; i < 4; i++) rect(ctx, secondary, 145 + i * 34, 45, 24, 11);
    rect(ctx, dark, 164, 91, 89, 5);
    rect(ctx, dark, 177, 109, 63, 4);
  } else {
    const pan = 9 * Math.sin(Math.PI * t);
    if (style === 'charlotte') {
      dot(ctx, light, 320, 52, 19);
      for (let i = 0; i < 16; i++) {
        const x = i * 28 - 13 - pan;
        const h = 19 + (i * 51) % 73;
        rect(ctx, dark, x, 134 - h, 26, h);
        for (let j = 10; j + 8 < h; j += 11) {
          rect(ctx, i % 2 ? light : secondary, x + 6, 134 - j, 2, 4);
          if ((i + j) % 3) rect(ctx, light, x + 16, 134 - j, 2, 4);
        }
      }
    } else if (style === 'chester') {
      dot(ctx, light, 332, 68, 30);
      rect(ctx, dark, 0, 111, 136, 60);
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(-18, 118);
      ctx.lineTo(64, 67);
      ctx.lineTo(148, 112);
      ctx.fill();
      rect(ctx, light, 24, 126, 28, 23);
      rect(ctx, light, 77, 126, 24, 23);
      for (let i = 0; i < 6; i++) rect(ctx, dark, 259 + 12 * i, 136, 5, 18);
    } else {
      for (let i = 0; i < 12; i++) rect(ctx, i % 2 ? sky1 : dark, i * 38 - pan, 0, 21, 144);
      rect(ctx, dark, 87, 37, 241, 77);
      rect(ctx, light, 92, 42, 231, 3);
      for (let i = 0; i < 23; i++) {
        const pulse = Math.sin(i * 0.76 + t * 34) * Math.cos(i * 0.39 + t * 25);
        rect(ctx, i % 4 ? primary : secondary, 102 + i * 9, 77 - 13 * Math.abs(pulse), 5, 4 + 26 * Math.abs(pulse));
      }
    }
    rect(ctx, dark, 0, 146, 416, 54);
    performer(ctx, 117 - pan, 138, 0.67, t * 25 + 2.1, secondary);
    performer(ctx, 210 + pan, 139, 1.02, t * 39, primary);
    performer(ctx, 301 - pan, 140, 0.72, t * 27 - 2, light);
  }
  rect(ctx, '#160d1a', 0, 190, 416, 10);
  rect(ctx, primary, 0, 190, 416 * t, 4);
  ctx.restore();
}

const STORY_LIGHT = {
  natural: ['#313c56', '#506186', '#c6dbff'],
  amber: ['#41283f', '#8e4b34', '#ffd394'],
  neon: ['#261654', '#49549c', '#df92fa'],
  'soft-box': ['#352f44', '#756785', '#ffe1df'],
};
const SHOT_NAMES = {
  'dolly-in': 'Dolly in', 'dolly-out': 'Dolly out', crane: 'Crane',
  orbit: 'Orbit', close: 'Close-up',
};

export function renderGramStoryboard(ctx, take, elapsed) {
  // Called solely for takes validated by the director replay schema.
  const index = Math.max(0, take.cues.findLastIndex((cue) => cue.atMs <= elapsed));
  const cue = take.cues[index];
  const nextMs = take.cues[index + 1]?.atMs ?? take.durationMs;
  const t = Math.max(0, Math.min(1, (elapsed - cue.atMs) / Math.max(1, nextMs - cue.atMs)));
  const [sky0, sky1, glow] = STORY_LIGHT[cue.lighting] ?? STORY_LIGHT.natural;
  const lens = { wide: 0.74, standard: 1, portrait: 1.28 }[cue.lens] ?? 1;
  const scale = lens * ({ 'dolly-in': 0.8 + t * 0.44, 'dolly-out': 1.23 - t * 0.44, crane: 0.87, orbit: 1.05, close: 1.56 }[cue.shot] ?? 1);
  const azimuth = Math.sin(cue.azimuth * Math.PI / 180);
  const x = 208 + azimuth * 52 + (cue.shot === 'orbit' ? Math.sin(t * Math.PI * 2) * 36 : 0);
  const y = 142 - (cue.shot === 'crane' ? t * 37 : 0);

  ctx.save();
  ctx.scale(ctx.canvas.width / 416, ctx.canvas.height / 200);
  const sky = ctx.createLinearGradient(0, 0, 0, 200);
  sky.addColorStop(0, sky0);
  sky.addColorStop(1, sky1);
  rect(ctx, sky, 0, 0, 416, 200);
  dot(ctx, glow, 207 + azimuth * 108, 86, 64 * scale);
  rect(ctx, sky0, 0, y + 4, 416, 56);
  performer(ctx, x, y, scale, elapsed / 250, sky1);
  rect(ctx, '#1b142b', 0, 0, 416, 17);
  rect(ctx, '#1b142b', 0, 178, 416, 22);
  rect(ctx, glow, 0, 178, 416 * elapsed / take.durationMs, 2);
  ctx.font = '600 11px system-ui';
  ctx.fillStyle = '#fff5ff';
  ctx.fillText('DIRECTOR STORYBOARD', 10, 12);
  ctx.fillText(`SHOT ${index + 1} · ${SHOT_NAMES[cue.shot] ?? 'Camera'} · ${cue.lighting}`, 10, 193);
  ctx.restore();
}
