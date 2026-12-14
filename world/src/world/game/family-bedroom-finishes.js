// Small deterministic albedo maps; no DOM, downloads, normals or extra meshes.
const TAU = Math.PI * 2;
function albedo(size, pixel) {
  const data = new Uint8Array(size*size*4);
  for (let z=0; z<size; z++) for (let x=0; x<size; x++) {
    const rgb = pixel(x,z,size);
    const i=(z*size+x)*4;
    for (let channel=0; channel<3; channel++) data[i+channel]=Math.round(Math.min(255,Math.max(0,rgb[channel])));
    data[i+3]=255;
  }
  return {size,data};
}
const edge = (v, length) => Math.min(v%length, length-v%length);
export function familyFloorAlbedo() {
  // 16 courses over the existing 2.56 m tile: boards are 160 mm wide.
  return albedo(256, (x,z,n) => {
    const board = z >>> 4;
    const u = x/n, phase = board*1.73;
    const groove = 16*Math.max(0,1-edge(z,16)/1.5);
    const joint = 12*Math.max(0,1-edge(x+(board*73)%n,n)/1.6);
    const grain = 5*Math.sin(z*1.91 + 1.4*Math.sin(TAU*u+phase))
      + 2.2*Math.sin(z*2.81 + 0.8*Math.cos(TAU*3*u+phase));
    const boardTone = ((board*19)%29-14)*0.8;
    const variation = boardTone + grain + 3*Math.cos(TAU*2*u+phase) - Math.max(groove,joint);
    return [118+variation, 87+variation*0.78, 61+variation*0.62];
  });
}
export function familyQuiltAlbedo() {
  // Washed cotton, soft sewn channels and a quiet hem; all placement and
  // shading geometry is still the original bed mesh.
  return albedo(128, (x,z,n) => {
    const u=(x+0.5)/n, v=(z+0.5)/n;
    const seamX = 10*Math.exp(-55*Math.sin(Math.PI*5*u)**2);
    const seamZ = 8*Math.exp(-55*Math.sin(Math.PI*6*v)**2);
    const puff = 7*Math.abs(Math.sin(Math.PI*5*u)*Math.sin(Math.PI*6*v));
    const thread = 1.8*Math.sin(TAU*23*u)*Math.sin(TAU*21*v);
    const folded = 2.8*Math.cos(TAU*(2.2*u+v));
    const hem = 8*Math.exp(-((Math.min(u,1-u,v,1-v)-0.035)**2)/0.00015);
    const tone=puff+thread+folded-Math.max(seamX,seamZ,hem);
    return [104+tone,121+tone,129+tone];
  });
}
