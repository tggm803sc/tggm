/** Local navigation only. No server, input relay, remote session, or desktop control. */
export function localViewerUrl(value) {
  if (typeof value !== 'string' || value.length > 1024) return null;
  const input = value.trim();
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/?#]|$)/i.test(input)) return null;
  try {
    const url = new URL(input);
    if (!['http:','https:'].includes(url.protocol) || !['localhost','127.0.0.1','[::1]'].includes(url.hostname) ||
        url.username || url.password) return null;
    return url.href;
  } catch { return null; }
}
if (typeof document !== 'undefined') {
  const field = document.getElementById('viewer-url');
  const link = document.getElementById('open-viewer');
  const status = document.getElementById('viewer-status');
  const clear = () => { link.hidden = true; link.removeAttribute('href'); };
  field.addEventListener('input', () => { clear(); status.textContent = 'Check the updated link before opening.'; });
  document.getElementById('check-viewer').addEventListener('click', () => {
    clear();
    const url = localViewerUrl(field.value);
    if (!url) {
      status.textContent = 'Use the existing http or https localhost link on this computer.';
      return;
    }
    link.href = url;
    link.hidden = false;
    status.textContent = 'Local link accepted. Open it to check that the view is refreshing.';
  });
}
