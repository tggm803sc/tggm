// Static source text is intentional: the iframe must not depend on bundler
// helpers, module imports, or closure bindings from the parent page.
export const FACE_SANDBOX_SOURCE = String.raw`(function runInFaceSandbox() {
  /* global parent */
  for (const name of ['RTCPeerConnection','webkitRTCPeerConnection','WebTransport','WebSocket']) {
    try { Object.defineProperty(window,name,{ value:undefined }); } catch {}
  }
  addEventListener('message', async event => {
    if (event.source !== parent || event.data?.kind !== 'tgg-face-input') return;
    const { assets, image } = event.data;
    const urls = assets.map(a => URL.createObjectURL(new Blob([a.bytes],{ type:a.mime })));
    let detector;
    const canvas = document.createElement('canvas');
    try {
      const { FaceLandmarker } = await import(urls[0]);
      detector = await FaceLandmarker.createFromOptions({ wasmLoaderPath:urls[1], wasmBinaryPath:urls[2] }, {
        baseOptions:{ modelAssetBuffer:new Uint8Array(assets[3].bytes), delegate:'CPU' },
        runningMode:'IMAGE', numFaces:2, minFaceDetectionConfidence:0.7, minFacePresenceConfidence:0.7,
      });
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d').drawImage(image,0,0);
      const result = detector.detect(canvas);
      parent.postMessage({ kind:'tgg-face-result', faces:result.faceLandmarks }, '*');
    } catch (error) {
      console.warn('Local face engine setup failed:',error?.message);
      parent.postMessage({ kind:'tgg-face-error' }, '*');
    } finally {
      image.close();
      canvas.width = canvas.height = 0;
      detector?.close();
      urls.forEach(url => URL.revokeObjectURL(url));
    }
  }, { once:true });
  parent.postMessage({ kind:'tgg-face-ready' }, '*');
})()`;
