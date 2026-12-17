const PNG = Buffer.from([137,80,78,71,13,10,26,10]);

function validate(image,width,height) {
  if (!Buffer.isBuffer(image) || image.length < 4096 || !image.subarray(0,8).equals(PNG)
      || image.readUInt32BE(8)!==13 || image.toString('ascii',12,16)!=='IHDR'
      || image.readUInt32BE(16)!==width || image.readUInt32BE(20)!==height) {
    throw Error('Required evidence did not contain the expected full-size PNG.');
  }
  return image;
}

// Retry only the final compositor capture, not the game, route or assertions.
// A second timeout is still a failed evidence gate.
export async function captureRequiredScreenshot({capture, settle, width, height, log=()=>{}}) {
  await settle();
  try { return validate(await capture(16000),width,height); }
  catch (error) {
    if (error?.name !== 'TimeoutError') throw error;
    log('Required screenshot timed out; retrying only the evidence capture once.');
  }
  await settle();
  return validate(await capture(25000),width,height);
}
