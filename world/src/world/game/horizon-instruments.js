/** Original Horizon instrument artwork. Both canvases are already allocated by the sedan. */
const LABEL_FONT = '600 12px system-ui, sans-serif';
const unit = (ctx, text, x, y, color = '#aebac1') => {
  ctx.fillStyle = color;
  ctx.font = LABEL_FONT;
  ctx.fillText(text, x, y);
};
const fuelColor = (fuel) => fuel <= 15 ? '#ffc478' : '#8bd7bf';
const motorText = (engine) => engine === 'running' ? 'READY' : engine === 'stalled' ? 'STALL' : 'OFF';

/**
 * Graphics quality can replace CanvasTexture.image with a lower-resolution
 * canvas. Keep text commands in the logical authored pixels and copy each
 * changed state into the live upload canvas without undoing that budget.
 */
function uploadLiveInstrument({ canvas, texture }) {
  const image = texture.image;
  if (image && image !== canvas) {
    const upload = image.getContext?.('2d');
    if (upload) upload.drawImage(canvas, 0, 0, image.width, image.height);
  }
  texture.needsUpdate = true;
}

export function drawHorizonCluster({ ctx, canvas, texture }, { mph, fuel, direction, engine, brake }) {
  const { width, height } = canvas;
  ctx.fillStyle = '#0b1014';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#45535b';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // A physical-style speed scale, not a tachometer inferred from road speed.
  const first = Math.PI * 0.86;
  const sweep = Math.PI * 1.28;
  for (let tick = 0; tick <= 10; tick++) {
    const a = first + sweep * tick / 10;
    const major = tick % 2 === 0;
    const inner = major ? 47 : 51;
    ctx.strokeStyle = major ? '#a9b4bb' : '#617078';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(93 + Math.cos(a) * inner, 83 + Math.sin(a) * inner);
    ctx.lineTo(93 + Math.cos(a) * 56, 83 + Math.sin(a) * 56);
    ctx.stroke();
  }
  const needle = first + sweep * Math.min(mph, 100) / 100;
  ctx.strokeStyle = '#e8b974';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(93, 83);
  ctx.lineTo(93 + Math.cos(needle) * 45, 83 + Math.sin(needle) * 45);
  ctx.stroke();
  unit(ctx, '0', 41, 104);
  unit(ctx, '100', 150, 104);
  unit(ctx, 'MPH', 93, 115);

  ctx.fillStyle = '#ecf3f5';
  ctx.font = '700 47px system-ui, sans-serif';
  ctx.fillText(String(mph), 208, 71);
  unit(ctx, 'MPH', 208, 101);
  ctx.fillStyle = direction === 'R' ? '#ffc478' : '#b9e9df';
  ctx.font = '700 32px system-ui, sans-serif';
  ctx.fillText(direction, 281, 71);
  unit(ctx, 'GEAR', 281, 100);
  ctx.fillStyle = '#26323a';
  ctx.fillRect(174, 130, 126, 5);
  ctx.fillStyle = fuelColor(fuel);
  ctx.fillRect(174, 130, 126 * fuel / 100, 5);
  ctx.textAlign = 'left';
  unit(ctx, 'FUEL ' + fuel + '%', 174, 143, fuelColor(fuel));
  ctx.textAlign = 'right';
  unit(ctx, brake ? 'BRAKE' : motorText(engine), 300, 143, brake ? '#ff9c88' : '#aebac1');
  uploadLiveInstrument({ canvas, texture });
}

export function drawHorizonConsole({ ctx, canvas, texture }, { mph, fuel, direction, engine, brake }) {
  const { width, height } = canvas;
  ctx.fillStyle = '#0b1014';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#43525a';
  ctx.lineWidth = 2;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (direction === 'R') {
    unit(ctx, 'HORIZON · REVERSE', 15, 23, '#ffc478');
    unit(ctx, 'CHECK SURROUNDINGS', 15, 70, '#ecf3f5');
    // The game has no rear-facing camera feed in this display. Say so rather
    // than painting a fake video with invented distances or obstacles.
    unit(ctx, 'NO CAMERA FEED', 15, 111, '#aebac1');
  } else {
    unit(ctx, 'MERIDIAN HORIZON', 15, 23, '#d5bb96');
    unit(ctx, 'VEHICLE STATUS', 15, 49);
    unit(ctx, 'GEAR ' + direction + '   ·   ' + motorText(engine), 15, 79, '#ecf3f5');
    unit(ctx, brake ? 'BRAKE ACTIVE' : 'FUEL ' + fuel + '%', 15, 108, brake ? '#ff9c88' : fuelColor(fuel));
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ecf3f5';
  ctx.font = '700 29px system-ui, sans-serif';
  ctx.fillText(String(mph), width - 14, 66);
  unit(ctx, 'MPH', width - 14, 95);
  uploadLiveInstrument({ canvas, texture });
}
