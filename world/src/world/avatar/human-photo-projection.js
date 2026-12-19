/** Local colour textures only: no model, identity inference or reconstruction. */
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_EDGE = 4096;
const MAX_PIXELS = 8_000_000;
const SOURCE_EDGE = 512;
const FACE_SIZE = 384;
export const GARMENTS = Object.freeze({
  hoodie: 'Hoodie', tee: 'Tee', jacket: 'Jacket', sneakers: 'Sneakers',
});

export const FACE_GUIDES = Object.freeze({
  front: Object.freeze([
    { label: 'Left eye in the picture', target: [-.43,.09] },
    { label: 'Right eye in the picture', target: [.43,.09] },
    { label: 'Chin tip', target: [0,-.92] },
    { label: 'Clean cheek skin (avoiding hair or makeup)', target: null },
  ]),
  side: Object.freeze([
    { label: 'Eye center', target: [.82,.09] },
    { label: 'Ear center', target: [.01,-.04] },
    { label: 'Chin tip', target: [.37,-.92] },
  ]),
});

function sizeOk(width, height) {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 &&
    width <= MAX_EDGE && height <= MAX_EDGE && width * height <= MAX_PIXELS;
}

/** Read dimensions before invoking the platform image decoder. No SVG/GIF or data URLs. */
export function rasterHeader(input) {
  const a = input instanceof Uint8Array ? input : new Uint8Array(input);
  const b = new DataView(a.buffer, a.byteOffset, a.byteLength);
  let width, height, mime;
  if (a.length >= 33 && [137,80,78,71,13,10,26,10].every((n,i) => a[i] === n) &&
      b.getUint32(8) === 13 && b.getUint32(12) === 0x49484452) {
    width = b.getUint32(16); height = b.getUint32(20); mime = 'image/png';
  } else if (a.length >= 4 && a[0] === 255 && a[1] === 216) {
    let i = 2;
    const sof = new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    while (i + 3 < a.length && a[i++] === 255) {
      while (a[i] === 255) i++;
      const marker = a[i++];
      if (marker === 0xda || marker === 0xd9 || i + 1 >= a.length) break;
      const length = b.getUint16(i);
      if (length < 2 || i + length > a.length) break;
      if (sof.has(marker) && length >= 8) {
        width = b.getUint16(i + 5); height = b.getUint16(i + 3); mime = 'image/jpeg'; break;
      }
      i += length;
    }
  }
  if (!mime || !sizeOk(width, height)) throw new Error('Choose a PNG or JPEG up to 4096 pixels per side and 8 megapixels.');
  return {width,height,mime};
}

function canvas(width, height = width) {
  const el = document.createElement('canvas');
  el.width = width; el.height = height;
  return el;
}

export function clearPhotoCanvas(source) {
  if (source) { source.width = 0; source.height = 0; }
}

export async function decodeLocalPhoto(file) {
  if (!file || !Number.isFinite(file.size) || file.size < 4 || file.size > MAX_PHOTO_BYTES) {
    throw new Error('Choose a PNG or JPEG file up to 8 MB.');
  }
  rasterHeader(await file.arrayBuffer());
  const image = await createImageBitmap(file);
  try {
    if (!sizeOk(image.width,image.height)) throw new Error('Decoded image exceeds the pixel limit.');
    const scale = Math.min(1,SOURCE_EDGE / Math.max(image.width,image.height));
    const source = canvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)));
    source.getContext('2d').drawImage(image,0,0,source.width,source.height);
    return source;
  } finally { image.close(); }
}

/** Affine map from three points on the sculpt to three manually placed image points. */
export function photoTransform(targets, points) {
  if (targets.length !== 3 || points.length !== 3 || points.some(p =>
    !p || p.length !== 2 || p.some(v=>!Number.isFinite(v)||v<0||v>1))) throw new Error('Place all three landmarks first.');
  const [[x0,y0],[x1,y1],[x2,y2]] = targets;
  const [a,b,c,d] = [x1-x0,x2-x0,y1-y0,y2-y0];
  const det = a*d-b*c;
  const [p,q,r] = points;
  const sourceArea = (q[0]-p[0])*(r[1]-p[1]) - (r[0]-p[0])*(q[1]-p[1]);
  if (!Number.isFinite(det) || Math.abs(det)<.001 || Math.abs(sourceArea)<.003) {
    throw new Error('Landmarks are too close or nearly in a line. Undo and place them farther apart.');
  }
  return (x,y) => {
    const s = ((x-x0)*d-(y-y0)*b)/det;
    const t = ((y-y0)*a-(x-x0)*c)/det;
    return [p[0] + (q[0]-p[0])*s + (r[0]-p[0])*t, p[1] + (q[1]-p[1])*s + (r[1]-p[1])*t];
  };
}

const clamp = (v, lo=0, hi=1) => Math.min(hi,Math.max(lo,v));
const smooth = (a,b,n) => { const t=clamp((n-a)/(b-a)); return t*t*(3-2*t); };
function pixels(source) {
  const { width,height } = source;
  return {width,height,rgba:source.getContext('2d').getImageData(0,0,width,height).data};
}
function sample({width,height,rgba},x,y) {
  if (x<0 || x>1 || y<0 || y>1) return null;
  const u=x*(width-1),v=y*(height-1), i=Math.floor(u), j=Math.floor(v);
  const s=u-i,t=v-j, r=Math.min(i+1,width-1), b=Math.min(j+1,height-1);
  const offsets=[(i+j*width)*4,(r+j*width)*4,(i+b*width)*4,(r+b*width)*4];
  return Array.from({length:4},(_,k)=>rgba[offsets[0]+k]*(1-s)*(1-t)+rgba[offsets[1]+k]*s*(1-t)+rgba[offsets[2]+k]*(1-s)*t+rgba[offsets[3]+k]*s*t);
}
export function sampleCheek(image, point) {
  if (point?.length!==2 || !point.every(v=>Number.isFinite(v)&&v>=0&&v<=1)) throw new Error('Mark a patch of clean cheek skin.');
  const cells=[];
  for(let y=-2;y<=2;y++) for(let x=-2;x<=2;x++){
    const rgba=sample(image,point[0]+x*.006,point[1]+y*.006);
    if(rgba?.[3]>230) cells.push(rgba);
  }
  if(cells.length<7) throw new Error('The chosen skin patch is transparent. Place the cheek point on the photo.');
  const median=i=>cells.map(cell=>cell[i]).sort((a,b)=>a-b)[Math.floor(cells.length/2)];
  return [0,1,2].map(i=>Math.round(median(i)));
}

export function skullUvPoint(u,y) {
  // The Studio sculpt deforms Three SphereGeometry but preserves its UVs.
  // Front of the +Z-facing head is u=.25; image v runs downward.
  const theta=Math.PI*y, phi=2*Math.PI*u, r=Math.sin(theta);
  return [-Math.cos(phi)*r,Math.cos(theta),Math.sin(phi)*r];
}

export function bakeFacePreview(front, frontPoints, side, sidePoints) {
  const frontImage = pixels(front), sideImage=side ? pixels(side) : null;
  const frontMap=photoTransform(FACE_GUIDES.front.slice(0,3).map(x=>x.target),frontPoints.slice(0,3));
  const sideMap=sideImage ? photoTransform(FACE_GUIDES.side.map(p=>p.target),sidePoints) : null;
  const tone=sampleCheek(frontImage,frontPoints[3]);
  const out=canvas(FACE_SIZE);
  const ctx=out.getContext('2d'), image=ctx.createImageData(FACE_SIZE,FACE_SIZE);
  for(let t=0;t<FACE_SIZE;t++) for(let s=0;s<FACE_SIZE;s++){
    const [x,y,z]=skullUvPoint((s+.5)/FACE_SIZE,(t+.5)/FACE_SIZE), i=4*(s+t*FACE_SIZE);
    const f=smooth(.11,.77,z)*(1-smooth(.76,.98,Math.abs(y)));
    const p=sideImage ? smooth(.30,.83,Math.abs(x))*smooth(-.41,.16,z)*(1-smooth(.71,.96,Math.abs(y)))*(1-f) : 0;
    const frontPixel=f>.001 ? sample(frontImage,...frontMap(x,y)) : null;
    const sidePixel=p>.001 ? sample(sideImage,...sideMap(z,y)) : null;
    const alphaFront=frontPixel ? frontPixel[3]/255*f : 0;
    const alphaSide=sidePixel ? sidePixel[3]/255*p : 0;
    for(let c=0;c<3;c++) image.data[i+c]=tone[c]*(1-alphaFront-alphaSide)+(frontPixel?.[c]||0)*alphaFront+(sidePixel?.[c]||0)*alphaSide;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  return {canvas:out, tone:'#'+tone.map(n=>n.toString(16).padStart(2,'0')).join('')};
}
