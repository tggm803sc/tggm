export const PREVIEW_AUTOSAVE_MS = 60_000;

export function startPreviewAutosave(save, { start = setInterval, stop = clearInterval, page = globalThis.window } = {}) {
  const handle = start(save, PREVIEW_AUTOSAVE_MS);
  page?.addEventListener('pagehide', save);
  return () => {
    stop(handle);
    page?.removeEventListener('pagehide', save);
  };
}
