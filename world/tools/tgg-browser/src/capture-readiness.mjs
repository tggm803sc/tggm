export const CINEMATIC_FINAL_VIEWPORT = Object.freeze({ width: 1440, height: 900 });

export function isCinematicFinalViewport(viewport) {
  return viewport?.width === CINEMATIC_FINAL_VIEWPORT.width &&
    viewport?.height === CINEMATIC_FINAL_VIEWPORT.height;
}

export function captureReadinessPlan(viewport) {
  const finalCinematic = isCinematicFinalViewport(viewport);
  return {
    frameCount: finalCinematic ? 3 : 2,
    timeoutMs: finalCinematic ? 15000 : 10000,
    waitForFonts: false,
    waitForNetworkIdle: false,
  };
}

export async function waitForCaptureReadiness(page, { viewport, timeoutMs } = {}) {
  const plan = captureReadinessPlan(viewport);
  if (timeoutMs !== undefined) plan.timeoutMs = timeoutMs;

  await page.evaluate(({ frameCount, timeoutMs }) => new Promise((resolve, reject) => {
    let paintedFrames = 0;
    const timeout = setTimeout(
      () => reject(new Error(`WebGL paint readiness timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );

    const frame = () => {
      paintedFrames += 1;
      if (paintedFrames < frameCount) {
        requestAnimationFrame(frame);
        return;
      }

      clearTimeout(timeout);
      resolve({
        paintedFrames,
        canvases: document.querySelectorAll('canvas').length,
        readyState: document.readyState,
      });
    };

    requestAnimationFrame(frame);
  }), plan);
}
