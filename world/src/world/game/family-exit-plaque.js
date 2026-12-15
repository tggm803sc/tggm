import { DataTexture, LinearFilter, RGBAFormat, SRGBColorSpace } from 'three';

// Small fixed glyph set for the two original TGG family-house wayfinding signs.
// No DOM/canvas or external font lookup; the browser and Node build the same map.
const glyphs = {
  A:[14,17,17,31,17,17,17], C:[14,17,16,16,16,17,14],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31],
  F:[31,16,16,30,16,16,16], G:[14,17,16,23,17,17,14],
  H:[17,17,17,31,17,17,17], I:[31,4,4,4,4,4,31],
  L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17],
  N:[17,25,21,19,17,17,17], O:[14,17,17,17,17,17,14],
  R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30],
  T:[31,4,4,4,4,4,4], Y:[17,17,10,4,4,4,4],
};
export function familyExitPlaqueTexture(label, hint) {
  const width = 256, height = 96;
  const data = new Uint8Array(width * height * 4);
  function rect(x, y, w, h, rgb) {
    for (let j=y; j<y+h; j++) for (let i=x; i<x+w; i++) {
      if (i >= 0 && i < width && j >= 0 && j < height)
        data.set([rgb[0], rgb[1], rgb[2], 255], ((height - 1 - j) * width + i) * 4);
    }
  }
  rect(0, 0, width, height, [56, 41, 31]);
  const trim = [142, 111, 80];
  rect(4, 4, 248, 2, trim);
  rect(4, 90, 248, 2, trim);
  rect(4, 4, 2, 88, trim);
  rect(250, 4, 2, 88, trim);
  function text(value, y, scale, rgb) {
    let x = Math.floor((width - (value.length * 6 - 1) * scale) / 2);
    for (const glyph of value) {
      const cells = glyphs[glyph];
      for (let row=0; cells && row<7; row++) for (let col=0; col<5; col++)
        if (cells[row] & (16 >> col)) rect(x + col * scale, y + row * scale, scale, scale, rgb);
      x += 6 * scale;
    }
  }
  text(label, 20, 4, [243,217,175]);
  text(hint, 61, 2, [219,187,145]);
  const map = new DataTexture(data, width, height, RGBAFormat);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}
